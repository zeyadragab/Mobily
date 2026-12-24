import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { changeRepairStatus, finishRepair, useRepairSkipTesting, type RepairDetail, type RepairPartRequest } from '../lib/repairs'
import { Button, ErrorText, Modal } from './ui'

type Step = { title: string; hint: string; target?: string; action?: string; quick?: 'finish' | 'test' }

/** What the person at the bench should do right now, in plain words. */
export function nextStep(order: RepairDetail, requests: RepairPartRequest[], skipTesting = false): Step {
  const open = requests.filter((request) => request.status === 'pending' || request.status === 'approved')
  const missingInfo = requests.some((request) => request.status === 'pending' && (!request.vendor_name || request.unit_cost == null))
  switch (order.status) {
    case 'received':
      return { title: '١. ابدأ فحص الجهاز', hint: 'استلم الجهاز من الكاشير واضغط ابدأ الفحص.', target: 'step-start', action: 'ابدأ الفحص' }
    case 'diagnosing':
      return { title: '٢. افحص الجهاز وسعّره', hint: 'اكتب المشكلة، وحدد هل الجهاز محتاج قطع غيار، واكتب المصنعية.', target: 'step-quote', action: 'افتح التسعير' }
    case 'awaiting_approval':
      if (!order.customer_informed_at) return { title: '٣. بلّغ العميل بالسعر', hint: 'كلّم العميل وسجّل إنه اتبلّغ، أو سجّل ردّه على طول.', target: 'step-contact', action: 'إبلاغ العميل' }
      return { title: '٤. سجّل رد العميل', hint: 'العميل وافق ولا رفض؟ اضغط الزر المناسب عشان يبدأ الإصلاح.', target: 'step-contact', action: 'رد العميل' }
    case 'awaiting_part':
      if (missingInfo) return { title: 'اكتب بيانات شراء القطعة', hint: 'اسم المورد وسعر القطعة وهل اتدفعت، عشان المالك يوافق.', target: 'step-parts', action: 'بيانات الشراء' }
      return { title: open.length ? 'بانتظار موافقة المالك ووصول القطعة' : 'بانتظار القطعة', hint: 'المالك يوافق ويستلم القطعة من تبويب «طلبات القطع». الأمر هيكمل لوحده أول ما توصل.' }
    case 'repairing':
      return { title: '٥. اصلح الجهاز', hint: skipTesting ? 'لما تخلص اضغط تم الإصلاح، والجهاز هيبقى جاهز للتسليم.' : 'لما تخلص اضغط تم الإصلاح عشان يروح للاختبار.', quick: 'finish', action: 'تم الإصلاح' }
    case 'testing':
      return { title: '٦. اختبر الجهاز', hint: 'لو شغال تمام اضغط اجتاز الاختبار. ولو فيه مشكلة رجّعه للإصلاح.', quick: 'test', action: 'اجتاز الاختبار' }
    case 'ready':
      return { title: '٧. سلّم الجهاز للعميل', hint: 'اقبض المتبقي، اختار مدة الضمان، واضغط تأكيد التسليم.', target: 'step-money', action: 'الدفع والتسليم' }
    case 'cancelled':
    case 'unrepairable':
      return { title: 'سلّم الجهاز للعميل', hint: 'الإصلاح ما اتمش. سلّم الجهاز للعميل من «الدفع والتسليم».', target: 'step-money', action: 'الدفع والتسليم' }
    default:
      return { title: 'تم التسليم', hint: 'الأمر اتقفل. مفيش خطوات تانية.' }
  }
}

function useStepActions({ order, requests, canWork, onStart, onChanged, onDone }: Props & { onDone?: () => void }) {
  const skip = useRepairSkipTesting()
  const skipTesting = skip.data === true
  const step = nextStep(order, requests, skipTesting)
  const move = useMutation({
    mutationFn: async (kind: 'finish' | 'pass' | 'fail') => {
      if (kind === 'finish') await finishRepair(order, skipTesting)
      else if (kind === 'pass') await changeRepairStatus(order, 'ready', 'اجتاز الاختبار')
      else await changeRepairStatus(order, 'repairing', 'فشل الاختبار ورجع للإصلاح')
    },
    onSuccess: async () => { await onChanged(); onDone?.() },
  })
  function go() {
    onDone?.()
    if (step.quick) { move.mutate(step.quick === 'finish' ? 'finish' : 'pass'); return }
    if (step.target === 'step-start' && onStart) { onStart(); return }
    const el = step.target ? document.getElementById(step.target) : null
    if (el) {
      if (el instanceof HTMLDetailsElement) el.open = true
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
  const mayAct = !step.quick || canWork
  return { step, move, go, mayAct }
}

type Props = {
  order: RepairDetail; requests: RepairPartRequest[]; canWork: boolean
  onStart?: () => void; onChanged: () => Promise<void>
}

export default function RepairNextStep(props: Props) {
  const { step, move, go, mayAct } = useStepActions(props)
  return (
    <section aria-live="polite" className="space-y-2 rounded-2xl border border-accent/40 bg-accent/10 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <p className="text-xs text-muted">الخطوة الجاية</p>
          <h3 className="text-lg font-bold">{step.title}</h3>
          <p className="text-sm text-muted">{step.hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {step.quick === 'test' && props.canWork &&
            <Button disabled={move.isPending} onClick={() => move.mutate('fail')}>فشل · رجّعه للإصلاح</Button>}
          {step.action && mayAct && <Button variant="primary" disabled={move.isPending} onClick={go}>{move.isPending ? 'جارٍ الحفظ…' : step.action}</Button>}
        </div>
      </div>
      <ErrorText error={move.error} />
    </section>
  )
}

/** Popup shown once per order and step when an order is opened: says what to do and does it in one tap. */
export function RepairGuidePopup(props: Props) {
  const key = `guide:${props.order.id}:${props.order.status}:${props.order.customer_informed_at ? 'i' : 'n'}`
  const [open, setOpen] = useState(() => !sessionStorage.getItem(key))
  const close = () => { sessionStorage.setItem(key, '1'); setOpen(false) }
  const { step, move, go, mayAct } = useStepActions({ ...props, onDone: close })
  if (!open || props.order.status === 'delivered') return null
  return (
    <Modal open onClose={close} title="اعمل إيه دلوقتي؟"
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button onClick={close}>فهمت، هكمل بنفسي</Button>
        {step.action && mayAct && <Button variant="primary" disabled={move.isPending} onClick={go}>{step.action}</Button>}
      </div>}>
      <div className="space-y-2 py-2">
        <h3 className="text-xl font-bold">{step.title}</h3>
        <p className="text-base text-muted">{step.hint}</p>
        <ErrorText error={move.error} />
      </div>
    </Modal>
  )
}
