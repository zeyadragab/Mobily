/**
 * The home menu, modelled on the store's old desktop system: a short column of coloured section
 * buttons, and each section opens a screen of big icon tiles. Pages keep their routes; this only
 * decides how they are grouped, so access rules (roles, locked pages, hidden modules) still apply.
 */
export type Section = {
  id: string
  label: string
  /** Button colour (old system: blue basics, green operations, yellow reports, red HR). */
  color: string
  /** Text colour on that button: dark on the yellow one. */
  fg: string
  /** What happens here, in the order people usually do it. Shown as a strip on the section screen. */
  flow?: string[]
  /** Page paths, in workflow order. A page may appear in more than one section. */
  pages: string[]
}

export const SECTIONS: Section[] = [
  {
    id: 'basics', label: 'البيانات الأساسية', color: '#2f7cf6', fg: '#fff',
    flow: ['عرّف الأصناف', 'عرّف الموردين', 'ظبّط الخزائن والمحافظ'],
    pages: ['/products', '/suppliers', '/devices', '/accounts'],
  },
  {
    id: 'purchases', label: 'حركة المشتريات والموردين', color: '#1fa855', fg: '#fff',
    flow: ['طلب شراء', 'استلام وتوريد', 'سداد للمورد'],
    pages: ['/purchase-orders', '/supply', '/suppliers', '/supplier-accounts'],
  },
  {
    id: 'sales', label: 'حركات العملاء والمبيعات', color: '#1fa855', fg: '#fff',
    flow: ['فاتورة بيع', 'تحصيل أو تقسيط', 'مرتجع عند اللزوم'],
    pages: ['/sales', '/online-orders', '/offers', '/customers', '/installments', '/returns', '/trade-in', '/wallet-ops', '/bills'],
  },
  {
    id: 'repairs', label: 'الصيانة', color: '#1fa855', fg: '#fff',
    flow: ['استلام الجهاز من العميل', 'الفني يصلّح', 'تسليم الجهاز'],
    pages: ['/repairs', '/maintenance'],
  },
  {
    id: 'vouchers', label: 'الخزينة والمصروفات', color: '#1fa855', fg: '#fff',
    flow: ['افتح الوردية', 'سجّل المصروفات والداخل والخارج', 'اقفل الوردية'],
    pages: ['/cash', '/expenses', '/inout', '/accounts'],
  },
  {
    id: 'stock', label: 'المخازن والأجهزة', color: '#f2c230', fg: '#1a1500',
    flow: ['شوف الكميات', 'اجرد', 'سجّل التالف'],
    pages: ['/inventory', '/devices', '/supply'],
  },
  {
    id: 'reports', label: 'التقارير والحسابات', color: '#f2c230', fg: '#1a1500',
    pages: ['/reports', '/transactions', '/accounts', '/customers', '/supplier-accounts', '/mobile-tax'],
  },
  {
    id: 'hr', label: 'الموارد البشرية', color: '#e0392f', fg: '#fff',
    pages: ['/attendance', '/employee-accounts', '/team'],
  },
  {
    id: 'control', label: 'الرقابة والإعدادات', color: '#5b6477', fg: '#fff',
    pages: ['/approvals', '/notifications', '/audit', '/security', '/backup', '/settings', '/campaigns'],
  },
]

/** A line under each tile, and a sharper icon than the sidebar one. */
export const TILE: Record<string, { icon: string; desc: string }> = {
  '/products': { icon: 'phone', desc: 'الأصناف وأسعارها وصورها' },
  '/suppliers': { icon: 'truck', desc: 'بيانات الموردين وأرقامهم' },
  '/devices': { icon: 'phone', desc: 'كل جهاز بالسيريال/IMEI وحالته' },
  '/accounts': { icon: 'bank', desc: 'أرصدة الخزينة والمحافظ والبنوك' },
  '/purchase-orders': { icon: 'clipboard', desc: 'اطلب بضاعة من مورد وتابع استلامها' },
  '/supply': { icon: 'download', desc: 'استلام بضاعة، جرد، وتالف/عجز' },
  '/supplier-accounts': { icon: 'book', desc: 'كشف حساب المورد: ليه وعليه' },
  '/sales': { icon: 'receipt', desc: 'فاتورة بيع جديدة وسجل الفواتير' },
  '/online-orders': { icon: 'globe', desc: 'طلبات الموقع وتجهيزها' },
  '/offers': { icon: 'tag', desc: 'العروض والباقات والخصومات' },
  '/customers': { icon: 'users', desc: 'كشف حساب العميل وديونه وبياناته' },
  '/installments': { icon: 'calendar', desc: 'خطط التقسيط والمستحق والتحصيل' },
  '/returns': { icon: 'return', desc: 'مرتجع عميل وفحص وضمان' },
  '/trade-in': { icon: 'swap', desc: 'شراء مستعمل أو تبديل جهاز' },
  '/wallet-ops': { icon: 'wallet', desc: 'إرسال واستقبال فلوس المحافظ' },
  '/bills': { icon: 'card', desc: 'تحصيل فواتير وخدمات' },
  '/repairs': { icon: 'repair', desc: 'استلام جهاز للصيانة ومتابعته وتسليمه' },
  '/maintenance': { icon: 'clipboard', desc: 'لوحة الفني: شغل اليوم وطلبات القطع' },
  '/cash': { icon: 'wallet', desc: 'فتح وقفل الوردية والأدراج' },
  '/expenses': { icon: 'coins', desc: 'تسجيل المصروفات' },
  '/inout': { icon: 'swap', desc: 'مبالغ داخلة وخارجة من الخزينة' },
  '/inventory': { icon: 'stock', desc: 'كميات المخزون وحركة الأصناف' },
  '/reports': { icon: 'chart', desc: 'تقارير المبيعات والأرباح' },
  '/transactions': { icon: 'log', desc: 'كل المعاملات المالية' },
  '/mobile-tax': { icon: 'percent', desc: 'ضريبة الموبايل' },
  '/attendance': { icon: 'clock', desc: 'الحضور والانصراف' },
  '/employee-accounts': { icon: 'user', desc: 'سلف ومستحقات الموظفين' },
  '/team': { icon: 'users', desc: 'المستخدمون وصلاحياتهم' },
  '/approvals': { icon: 'check', desc: 'طلبات منتظرة موافقتك' },
  '/notifications': { icon: 'bell', desc: 'التنبيهات والمهام' },
  '/audit': { icon: 'log', desc: 'سجل كل ما حصل في النظام' },
  '/security': { icon: 'shield', desc: 'الأمان والجلسات' },
  '/backup': { icon: 'database', desc: 'حجم البيانات والنسخ الاحتياطي' },
  '/settings': { icon: 'cog', desc: 'بيانات المتجر والطباعة والوحدات' },
  '/campaigns': { icon: 'chat', desc: 'حملات واتساب' },
}

const LAST_KEY = 'ps:last-section'

export function rememberSection(id: string) {
  try { sessionStorage.setItem(LAST_KEY, id) } catch { /* private mode: falls back to the first match */ }
}

/** Which section the user is "in": the hub they are on, else the one they came from, else the first that holds the page. */
export function sectionIdFor(pathname: string, visible: Section[]): string | undefined {
  const hub = pathname.match(/^\/s\/([^/]+)/)
  if (hub) return hub[1]
  const holds = (s: Section) => s.pages.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  let last: string | null = null
  try { last = sessionStorage.getItem(LAST_KEY) } catch { /* ignore */ }
  const remembered = visible.find((s) => s.id === last && holds(s))
  return (remembered ?? visible.find(holds))?.id
}
