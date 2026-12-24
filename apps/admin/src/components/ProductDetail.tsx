import { useState } from 'react'
import { CONDITION_AR, type Product, type Variant } from '../lib/data'
import { formatEGP, toMinor } from '../lib/money'
import { LABEL_SIZES, TRACKING_AR, isLabelSize, labelPrice, printLabels, type CategoryField, type LabelSize } from '../lib/catalog'
import { Button, Chip, Modal } from './ui'

type Props = {
  product: Product | null
  onClose: () => void
  onEdit?: (p: Product) => void
  stock: Map<string, number> | undefined
  costs: Map<string, string> | undefined
  canCost: boolean
  fields: CategoryField[]
  /** The category's own label size, if it has one. */
  categorySize: string | null
  defaultSize: LabelSize
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 text-sm last:border-0">
      <span className="text-muted">{k}</span>
      <span className="font-medium" dir="auto">{v}</span>
    </div>
  )
}

/** Read-only view of one product with every detail, and label printing for one variant (own copies and size). */
export default function ProductDetail({ product: p, onClose, onEdit, stock, costs, canCost, fields, categorySize, defaultSize }: Props) {
  const [size, setSize] = useState<LabelSize | ''>('')
  const [copies, setCopies] = useState<Record<string, string>>({})
  const effSize: LabelSize = size || (isLabelSize(categorySize) ? categorySize : defaultSize)

  async function print(v: Variant, name: string) {
    if (!v.barcode) return alert('هذا الصنف بلا باركود. افتح «تعديل» واضغط «توليد» أولًا.')
    const n = Math.max(1, Math.min(200, parseInt(copies[v.id] ?? '', 10) || Math.max(1, stock?.get(v.id) ?? 1)))
    await printLabels([{ name, detail: [v.color, v.storage].filter(Boolean).join(' / '), price: labelPrice(v.price), barcode: v.barcode, copies: n }], effSize)
  }

  return (
    <Modal
      open={!!p}
      onClose={onClose}
      wide
      title={p?.name ?? ''}
      footer={p && (
        <>
          <Button onClick={onClose}>إغلاق</Button>
          {onEdit && <Button variant="primary" onClick={() => onEdit(p)}>تعديل</Button>}
        </>
      )}
    >
      {p && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {!p.is_active ? <Chip>موقوف</Chip> : p.is_published ? <Chip tone="ok">منشور</Chip> : <Chip tone="info">مسودة</Chip>}
            <Chip>{p.categories?.name ?? 'بدون قسم'}</Chip>
            {p.brand && <Chip>{p.brand}</Chip>}
            <Chip>{TRACKING_AR[p.tracking_mode]}</Chip>
            <Chip>الوحدة: {p.unit}</Chip>
          </div>
          {p.description && <p className="text-sm text-muted" dir="auto">{p.description}</p>}

          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bg p-3 text-sm">
            <span className="font-semibold">طباعة ملصق</span>
            <span className="text-muted">المقاس:</span>
            <select className="rounded-[10px] border border-line bg-surface px-2 py-1" aria-label="مقاس الملصق" value={size} onChange={(e) => setSize(e.target.value as LabelSize | '')}>
              <option value="">{effSize} مم (تلقائي)</option>
              {Object.keys(LABEL_SIZES).map((k) => <option key={k} value={k}>{k} مم</option>)}
            </select>
            <span className="text-muted">وحدد عدد النسخ لكل صنف من الأسفل.</span>
          </div>

          <div className="space-y-3">
            {p.variants.map((v) => {
              const onHand = stock?.get(v.id) ?? 0
              const low = v.reorder_level > 0 && onHand <= v.reorder_level
              const attrs = Object.entries(v.attributes ?? {})
              const internal = new Set(fields.filter((f) => f.internal).map((f) => f.label))
              return (
                <div key={v.id} className="rounded-xl border border-line p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold" dir="auto">{[v.color, v.storage, CONDITION_AR[v.condition]].filter(Boolean).join(' / ')}</p>
                    <span className="flex items-center gap-2">
                      {!v.is_active && <Chip>موقوف</Chip>}
                      {onHand === 0 ? <Chip tone="warn">نفد</Chip> : low ? <Chip tone="warn">قرب ينتهي</Chip> : <Chip tone="ok">متاح</Chip>}
                    </span>
                  </div>
                  <div className="grid gap-x-8 sm:grid-cols-2">
                    <Row k="SKU" v={<span dir="ltr">{v.sku}</span>} />
                    <Row k="الباركود" v={v.barcode ? <span dir="ltr">{v.barcode}</span> : '—'} />
                    <Row k="سعر البيع" v={formatEGP(toMinor(v.price))} />
                    <Row k="سعر الجملة" v={v.wholesale_price ? formatEGP(toMinor(v.wholesale_price)) : '—'} />
                    {canCost && <Row k="التكلفة" v={costs?.get(v.id) ? formatEGP(toMinor(costs.get(v.id)!)) : '—'} />}
                    <Row k="المتاح بالمخزن" v={onHand} />
                    <Row k="حد إعادة الطلب" v={v.reorder_level} />
                    <Row k="الضمان" v={v.warranty_months ? `${v.warranty_months} شهر` : 'بدون'} />
                    {attrs.map(([k, x]) => (
                      <Row key={k} k={internal.has(k) ? `${k} (داخلي)` : k} v={typeof x === 'boolean' ? (x ? 'نعم' : 'لا') : String(x)} />
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      عدد النسخ
                      <input
                        className="w-20 rounded-[10px] border border-line bg-surface px-2 py-1"
                        inputMode="numeric" dir="ltr" aria-label="عدد النسخ"
                        placeholder={String(Math.max(1, onHand))}
                        value={copies[v.id] ?? ''}
                        onChange={(e) => setCopies((c) => ({ ...c, [v.id]: e.target.value.replace(/\D/g, '') }))}
                      />
                    </label>
                    <Button small onClick={() => void print(v, p.name)}>طباعة ملصق هذا الصنف</Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </Modal>
  )
}
