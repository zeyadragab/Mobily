/**
 * Offline help assistant: no API, no cost. It searches the answers the system already has
 * (per-page help, menu, tile descriptions, workflows) and only offers pages the person may open.
 */
import { HELP } from './help'
import { NAV, ROLE_LABEL, type AppRole } from './roles'
import { SECTIONS, TILE } from './sections'

export type Action = { path: string; label: string }
/** matched=false means nothing in the system's own help fits the question (the caller may then ask the AI). */
export type Answer = { text: string; actions: Action[]; matched: boolean }
export type Access = { allowed: (path: string) => boolean }

export const REFUSAL =
  'أنا مساعد النظام، بجاوب على أسئلة استخدام البرنامج بس: الصفحات والخطوات والصلاحيات. جرّب تسألني مثلًا «ازاي أعمل فاتورة بيع؟» أو «فين أشوف المخزون؟».'

/** Everyday words people use for a page, on top of its title and help text. Normalised the same way as the question. */
const SYNONYMS: Record<string, string> = {
  '/sales': 'فاتورة فواتير بيع بيع بايع كاشير خصم بيعة تعليق معلقة آجل نقدي فيزا سعر جملة تجزئة',
  '/returns': 'مرتجع ارجاع استرجاع رجع يرجع ارجع رد فلوس ضمان',
  '/customers': 'عميل عملاء دين ديون آجل تحصيل كشف حساب عميل مديونية',
  '/products': 'منتج منتجات صنف أصناف تكلفة باركود sku ملصق csv استيراد قائمة اسعار',
  '/inventory': 'مخزون كمية كميات رصيد ارصدة تسوية ناقص قرب ينتهي حركات',
  '/devices': 'جهاز اجهزة imei سيريال موبايل ضمان تتبع',
  '/repairs': 'صيانة تصليح عطل استلام جهاز عميل تسليم ايصال',
  '/maintenance': 'فني فنى لوحة صيانة قطع غيار طلب قطعة شغل اليوم',
  '/cash': 'وردية ورديه درج ادراج خزنة فتح قفل اقفل عد جرد درج',
  '/accounts': 'رصيد ارصدة حساب حسابات خزنة محفظة بنك تحويل',
  '/expenses': 'مصروف مصروفات صرف مصاريف',
  '/inout': 'داخل خارج وارد صادر فلوس خزينة',
  '/suppliers': 'مورد موردين مورّد تاجر',
  '/supplier-accounts': 'حساب مورد كشف مورد سداد مورد مستحقات مورد',
  '/purchase-orders': 'شراء طلب شراء اوردر بضاعة طلبية',
  '/supply': 'توريد استلام جرد تالف عجز بضاعة',
  '/online-orders': 'موقع طلبات اونلاين اونلاين حجز ويب',
  '/offers': 'عرض عروض باقة باقات خصم خصومات',
  '/installments': 'قسط اقساط تقسيط',
  '/trade-in': 'مستعمل تبديل استبدال شراء مستعمل',
  '/wallet-ops': 'محفظة ارسال استقبال فودافون كاش تحويل فلوس',
  '/bills': 'فواتير خدمات تحصيل كهرباء مياه نت شحن',
  '/reports': 'تقرير تقارير ارباح ربح مبيعات احصائيات',
  '/transactions': 'معاملات حركات مالية كل المعاملات',
  '/mobile-tax': 'ضريبة ضريبه موبايل',
  '/attendance': 'حضور انصراف غياب بصمة',
  '/employee-accounts': 'موظف موظفين سلفة سلف مرتب مرتبات مستحقات',
  '/team': 'مستخدم مستخدمين فريق صلاحيات اضافة موظف دور حساب موظف',
  '/approvals': 'موافقة موافقات طلب موافقة اعتماد رقم سري',
  '/notifications': 'تنبيه تنبيهات مهام اشعار اشعارات',
  '/audit': 'سجل عمليات تدقيق مين عمل ايه',
  '/security': 'امان جلسات خروج كلمة سر باسورد',
  '/backup': 'نسخة احتياطية نسخ احتياطي باك اب backup تصدير استرجاع تخزين حجم',
  '/settings': 'اعدادات بيانات المتجر طباعة طابعة وحدات اسم المتجر عنوان تليفون',
  '/campaigns': 'حملات واتساب رسائل',
}

const STOP = new Set(
  'انا عايز عاوز اعمل ازاي كيف فين اين ايه اية ما هو هي في من على الى الي عن مع لو ده دي دا ممكن لازم اريد اشوف اروح افتح اعرف شرح اشرح ممكن يعني هل ال كده طيب لي ليا لما بس كل مين سعر اسعار موبايل موبايلات جديد جديده اضيف اضافه'.split(' '),
)

export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // tashkeel, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(s: string): string[] {
  return norm(s)
    .split(' ')
    .map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w))
    .filter((w) => w.length > 1 && !STOP.has(w))
}

type Doc = { path: string; label: string; group: string; roles: AppRole[]; fields: [Set<string>, number][] }

const STEM = (w: string) => (w.length > 4 ? w.replace(/(ات|ين|ون|ها|ه|ي)$/, '') : w)

const DOCS: Doc[] = NAV.filter((n) => n.to !== '/').map((n) => {
  const h = HELP[n.to]
  const set = (t: string) => new Set(tokens(t).map(STEM))
  return {
    path: n.to,
    label: n.label,
    group: n.group,
    roles: n.roles,
    fields: [
      [set(n.label), 6],
      [set(SYNONYMS[n.to] ?? ''), 4],
      [set(TILE[n.to]?.desc ?? ''), 3],
      [set(h?.purpose ?? ''), 2],
      [set((h?.steps ?? []).join(' ')), 1],
      [set(h?.note ?? ''), 1],
    ],
  }
})

function score(d: Doc, q: string[]) {
  let s = 0
  for (const w of q) {
    const t = STEM(w)
    let best = 0
    for (const [f, weight] of d.fields) if (f.has(t)) best = Math.max(best, weight)
    s += best
  }
  return s
}

function pageAnswer(path: string): string {
  const d = NAV.find((n) => n.to === path)!
  const h = HELP[path]
  if (!h) return `${d.label}: ${TILE[path]?.desc ?? 'افتحها من القائمة.'}`
  const parts = [`${h.title}: ${h.purpose}`, '', 'الخطوات:', ...h.steps.map((s, i) => `${i + 1}. ${s}`)]
  if (h.note) parts.push('', `خد بالك: ${h.note}`)
  return parts.join('\n')
}

const GREET = /^(سلام|السلام|اهلا|مرحبا|هاي|هلا|صباح|مساء|hi|hello|hey)/
const WHO = /(انت مين|انت ايه|بتعمل ايه|تقدر تعمل ايه|مساعده|مساعدة|help)/

export function answerLocal(question: string, access: Access, roles: AppRole[]): Answer {
  const n = norm(question)
  if (!n) return { text: REFUSAL, actions: [], matched: true }
  if (WHO.test(n) || GREET.test(n)) {
    return {
      text: 'أهلًا! أنا مساعد النظام. اسألني عن أي صفحة أو عملية جوه البرنامج وأقولك الخطوات وأفتحلك الصفحة. مثلًا: «ازاي أعمل فاتورة بيع؟»، «ازاي أفتح الوردية؟»، «فين أشوف المخزون؟».',
      actions: [],
      matched: true,
    }
  }
  // Workflow questions: "إيه خطوات الصيانة؟" is answered by the section's flow strip first.
  const q = tokens(question)
  if (!q.length) return { text: REFUSAL, actions: [], matched: false }

  const ranked = DOCS.map((d) => ({ d, s: score(d, q) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  const top = ranked[0]
  if (!top || top.s < 4) {
    const sec = SECTIONS.find((s) => q.some((w) => norm(s.label).includes(STEM(w)) && STEM(w).length > 2))
    if (sec?.flow?.length) {
      const pages = sec.pages.filter((p) => access.allowed(p)).slice(0, 3)
      return {
        text: `${sec.label}: بتمشي كده: ${sec.flow.join(' ← ')}.`,
        actions: pages.map((p) => ({ path: p, label: NAV.find((x) => x.to === p)?.label ?? p })),
        matched: true,
      }
    }
    return { text: REFUSAL, actions: [], matched: false }
  }

  if (!access.allowed(top.d.path)) {
    const who = top.d.roles.map((r) => ROLE_LABEL[r]).join('، ')
    return {
      text: `صفحة «${top.d.label}» مش متاحة لحسابك (هي لـ: ${who}، أو المالك قفلها عليك). لو محتاجها اطلب من المالك أو المدير.`,
      actions: [],
      matched: true,
    }
  }

  const actions: Action[] = [{ path: top.d.path, label: top.d.label }]
  for (const r of ranked.slice(1, 3)) {
    if (r.s >= top.s * 0.7 && access.allowed(r.d.path)) actions.push({ path: r.d.path, label: r.d.label })
  }
  void roles
  return { text: pageAnswer(top.d.path), actions, matched: true }
}
