// Edge Function: ai-assistant
// AI fallback for the in-app help chat: the browser answers from the system's own help first and calls this ONLY
// when nothing local fits. It answers solely about how this system works and refuses everything else.
// Auth: the caller's own JWT (verify_jwt stays on). Roles and owner-locked pages come from the database using
// THEIR token, so it never explains a page the person cannot open.
// The Gemini key is read from the GEMINI_API_KEY secret, else from public.app_secrets (name = 'gemini_api_key',
// service-role only). It never reaches the browser.
// Optional env: GEMINI_MODEL (default gemini-3.5-flash), GEMINI_FALLBACK_MODEL (default gemini-3.5-flash-lite),
// AI_MAX_PER_10MIN (default 20 AI answers per person).
import { createClient } from "npm:@supabase/supabase-js@2";
import { allowedPages, askGemini, buildSystemPrompt, cleanHistory } from "./core.ts";
import {
  askGeminiJson, cleanFilterInput, cleanMapInput, filterPrompt, mapPrompt, validateFilter, validateMapping,
} from "./tasks.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash";
const FALLBACK = Deno.env.get("GEMINI_FALLBACK_MODEL") ?? "gemini-3.5-flash-lite";
const MAX_PER_WINDOW = Number(Deno.env.get("AI_MAX_PER_10MIN") ?? "20");
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

let cachedKey: { v: string; at: number } | null = null;
async function geminiKey(): Promise<string> {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (cachedKey && Date.now() - cachedKey.at < 300_000) return cachedKey.v;
  const { data } = await admin.from("app_secrets").select("value").eq("name", "gemini_api_key").maybeSingle();
  cachedKey = { v: data?.value ?? "", at: Date.now() };
  return cachedKey.v;
}

// Best-effort per-person throttle (per function instance). Keeps one runaway tab from burning the API quota.
const hits = new Map<string, number[]>();
function throttled(uid: string) {
  const now = Date.now();
  const recent = (hits.get(uid) ?? []).filter((t) => now - t < 600_000);
  recent.push(now);
  hits.set(uid, recent);
  if (hits.size > 500) for (const [k, v] of hits) if (v.every((t) => now - t >= 600_000)) hits.delete(k);
  return recent.length > MAX_PER_WINDOW;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ error: "method" }, 405);

  const caller = createClient(URL_, ANON, {
    global: { headers: { Authorization: req.headers.get("authorization") ?? "" } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: me } = await caller.auth.getUser();
  if (!me?.user) return reply({ error: "غير مصرح." }, 401);

  const key = await geminiKey();
  if (!key) return reply({ error: "الذكاء الاصطناعي لسه متفعّلش. اطلب من المالك يضيف المفتاح." }, 503);
  if (throttled(me.user.id)) return reply({ error: "أسئلة كتير في وقت قصير. استنى شوية وجرّب تاني." }, 429);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply({ error: "طلب غير صالح." }, 400); }
  const task = typeof b.task === "string" ? b.task : "";
  const history = task ? [] : cleanHistory(b.messages);
  if (!history) return reply({ error: "طلب غير صالح." }, 400);
  const path = typeof b.path === "string" && b.path.startsWith("/") ? b.path.slice(0, 80) : "/";

  const [r, pp] = await Promise.all([
    caller.from("user_roles").select("role").eq("user_id", me.user.id),
    caller.rpc("my_page_permissions"),
  ]);
  const roles = (r.data ?? []).map((x: { role: string }) => x.role);
  if (!roles.length) return reply({ error: "لا توجد صلاحيات لحسابك." }, 403);
  const denied = ((pp.data ?? []) as { page: string; allowed: boolean }[]).filter((x) => !x.allowed).map((x) => x.page);

  // The owner decides which roles may use the AI at all (Settings → المساعد الذكي) and how many answers
  // each person gets per 24h. Offline answers never reach this function, so they stay free.
  const { data: cfg } = await admin.from("ai_config").select("ai_roles").eq("id", true).maybeSingle();
  const aiRoles: string[] = cfg?.ai_roles ?? ["owner", "manager"];
  if (!roles.includes("owner") && !roles.some((x) => aiRoles.includes(x))) {
    return reply({ error: "الذكاء الاصطناعي مش متاح لدورك. المساعد لسه بيجاوب من شرح النظام." }, 403);
  }
  const { data: q } = await admin.rpc("ai_consume", { p_user: me.user.id });
  const slot = Array.isArray(q) ? q[0] : q;
  if (!slot) return reply({ error: "تعذّر التحقق من الحد اليومي. جرّب كمان شوية." }, 503);
  if (!slot.ok) {
    const hrs = Math.max(1, Math.ceil((new Date(slot.reset_at).getTime() - Date.now()) / 3_600_000));
    return reply({
      error: `وصلت للحد اليومي (${slot.n_limit} رد بالذكاء الاصطناعي). بيتجدد بعد حوالي ${hrs} ساعة. لحد وقتها المساعد بيجاوب من شرح النظام.`,
      limit: true, resets_at: slot.reset_at,
    }, 429);
  }
  // Anything but a good answer (Gemini down, bad input, not allowed): give the slot back.
  const refund = () => admin.rpc("ai_refund", { p_user: me.user.id });

  const handle = async (): Promise<Response> => {
  // Owner tasks: suggestions only (column mapping, list filter). Nothing is written here.
  if (task) {
    const canTask = roles.includes("owner") || roles.includes("manager");
    const gen = (system: string, user: string) => askGeminiJson({ apiKey: key, model: MODEL, fallbackModel: FALLBACK, system, user });
    try {
      if (task === "map_columns") {
        if (!canTask || denied.includes("/products")) return reply({ error: "المهمة دي للمالك والمدير بس." }, 403);
        const inp = cleanMapInput(b);
        if (!inp) return reply({ error: "طلب غير صالح." }, 400);
        const p = mapPrompt(inp);
        const mapping = validateMapping(await gen(p.system, p.user), inp.headers.length);
        if (!mapping) return reply({ error: "مقدرتش أطابق الأعمدة. اختارها بإيدك." }, 502);
        return reply({ mapping });
      }
      if (task === "make_filter") {
        if (!roles.some((r) => ["owner", "manager", "cashier", "warehouse", "accountant", "web_admin"].includes(r)) || denied.includes("/products")) {
          return reply({ error: "صفحة المنتجات مش متاحة لدورك." }, 403);
        }
        const inp = cleanFilterInput(b);
        if (!inp) return reply({ error: "طلب غير صالح." }, 400);
        const p = filterPrompt(inp);
        return reply({ filter: validateFilter(await gen(p.system, p.user), inp) });
      }
      return reply({ error: "مهمة غير معروفة." }, 400);
    } catch (e) {
      console.error("ai-assistant task failed:", e instanceof Error ? e.message : "unknown");
      return reply({ error: "المساعد الذكي مش متاح دلوقتي. جرّب كمان شوية." }, 502);
    }
  }

  try {
    const out = await askGemini({
      apiKey: key, model: MODEL, fallbackModel: FALLBACK, history,
      system: buildSystemPrompt(roles, denied, path),
      pages: allowedPages(roles, denied).map((p) => ({ path: p.path, label: p.label })),
    });
    return reply(out);
  } catch (e) {
    console.error("ai-assistant failed:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "المساعد الذكي مش متاح دلوقتي. جرّب كمان شوية." }, 502);
  }
  };
  const res = await handle();
  if (res.status !== 200) await refund();
  return res;
});
