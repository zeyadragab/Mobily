import { describe, expect, it } from 'vitest'
import { answerLocal, REFUSAL } from './localAssistant'
import { NAV, type AppRole } from './roles'

const as = (role: AppRole) => ({
  access: { allowed: (p: string) => NAV.some((n) => n.to === p && n.roles.includes(role)) },
  roles: [role],
})
const ask = (role: AppRole, q: string) => {
  const { access, roles } = as(role)
  return answerLocal(q, access, roles)
}

describe('offline assistant', () => {
  const cases: [AppRole, string, string][] = [
    ['cashier', 'ازاي أعمل فاتورة بيع بخصم؟', '/sales'],
    ['cashier', 'ازاي أفتح الوردية؟', '/cash'],
    ['cashier', 'العميل عايز يرجع موبايل', '/returns'],
    ['cashier', 'ازاي استقبل جهاز صيانة', '/repairs'],
    ['manager', 'فين أشوف المخزون', '/inventory'],
    ['owner', 'عايز اخد نسخة احتياطية', '/backup'],
    ['manager', 'عايز اضيف مورد جديد', '/suppliers'],
    ['cashier', 'عميل عليه دين عايز يسدد', '/customers'],
  ]
  it.each(cases)('%s: "%s" opens %s', (role, q, path) => {
    const a = ask(role, q)
    expect(a.actions[0]?.path).toBe(path)
  })

  it('does not offer pages the role cannot open', () => {
    const a = ask('cashier', 'عايز أشوف سجل العمليات')
    expect(a.actions).toHaveLength(0)
    expect(a.text).toContain('مش متاحة')
  })

  it.each(['اكتبلي قصيدة عن القمر', 'ايه أسعار الدولار النهارده؟', 'مين رئيس امريكا', ''])('refuses "%s"', (q) => {
    const a = ask('owner', q)
    expect(a.text).toBe(REFUSAL)
    expect(a.matched).toBe(q === '')
    expect(a.actions).toHaveLength(0)
  })
})
