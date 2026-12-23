// Edge Function: manage-staff
// Lets the OWNER add a staff member with a username + password, and remove one.
// Auth: the caller's own JWT (verify_jwt stays on) -> must hold the 'owner' role. All account changes use the
// service-role key, which never leaves this function. SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are provided automatically by Supabase.
// A username has no mailbox, so it is stored as a synthetic address: <username>@staff.phonestore.invalid
// (the admin login form adds the same suffix when the person types a name without "@").
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const STAFF_DOMAIN = "staff.phonestore.invalid";
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const ROLES = ["manager", "cashier", "warehouse", "accountant", "web_admin", "technician"]; // never 'owner'

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ error: "method" }, 405);

  // Who is calling, and are they the owner?
  const auth = req.headers.get("authorization") ?? "";
  const caller = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: me } = await caller.auth.getUser();
  if (!me?.user) return reply({ error: "غير مصرح." }, 401);
  const { data: isOwner } = await caller.rpc("has_role", { r: "owner" });
  if (isOwner !== true) return reply({ error: "المالك فقط يقدر يضيف أو يحذف مستخدمين." }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply({ error: "طلب غير صالح." }, 400); }

  if (b.action === "create") {
    const username = typeof b.username === "string" ? b.username.trim().toLowerCase() : "";
    const password = typeof b.password === "string" ? b.password : "";
    const fullName = typeof b.full_name === "string" ? b.full_name.trim().slice(0, 80) : "";
    const jobTitle = typeof b.job_title === "string" ? b.job_title.trim().slice(0, 80) : "";
    const role = typeof b.role === "string" ? b.role : "";
    if (!USERNAME.test(username)) return reply({ error: "اسم المستخدم: 3 إلى 30 حرف إنجليزي صغير أو أرقام أو . _ -" }, 400);
    if (password.length < 8 || password.length > 72) return reply({ error: "كلمة المرور لازم تكون 8 أحرف على الأقل." }, 400);
    if (fullName.length < 2) return reply({ error: "اكتب اسم الموظف." }, 400);
    if (!ROLES.includes(role)) return reply({ error: "دور غير صالح." }, 400);

    const { data: created, error } = await admin.auth.admin.createUser({
      email: `${username}@${STAFF_DOMAIN}`, password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (error || !created.user) {
      const dup = /already|registered|exists/i.test(error?.message ?? "");
      return reply({ error: dup ? "اسم المستخدم ده مستخدم قبل كده." : "تعذّر إنشاء الحساب." }, dup ? 409 : 400);
    }
    const id = created.user.id;
    const { error: e1 } = await admin.from("profiles").update({ full_name: fullName, job_title: jobTitle || null, is_active: true }).eq("id", id);
    const { error: e2 } = await admin.from("user_roles").insert({ user_id: id, role });
    if (e1 || e2) {
      await admin.auth.admin.deleteUser(id); // don't leave a half-made account behind
      return reply({ error: "تعذّر إعداد الحساب." }, 500);
    }
    return reply({ ok: true, id, username });
  }

  if (b.action === "remove") {
    const id = typeof b.user_id === "string" ? b.user_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "مستخدم غير صالح." }, 400);
    if (id === me.user.id) return reply({ error: "ما تقدرش تحذف حسابك." }, 400);
    const { data: target } = await admin.from("user_roles").select("role").eq("user_id", id);
    if ((target ?? []).some((r) => r.role === "owner")) {
      // Another owner may be removed, but never the last one.
      const { count } = await admin.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "owner");
      if ((count ?? 0) <= 1) return reply({ error: "ما ينفعش حذف آخر مالك." }, 400);
    }

    // Delete outright when nothing refers to the person; otherwise keep the history and just lock the account.
    const { error: delErr } = await admin.auth.admin.deleteUser(id);
    if (!delErr) return reply({ ok: true, mode: "deleted" });
    await admin.from("user_roles").delete().eq("user_id", id);
    await admin.from("profiles").update({ is_active: false }).eq("id", id);
    const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
    if (banErr) return reply({ error: "تعذّر إيقاف الحساب." }, 500);
    return reply({ ok: true, mode: "deactivated" });
  }

  return reply({ error: "إجراء غير معروف." }, 400);
});
