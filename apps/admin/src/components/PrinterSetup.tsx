import { useEffect, useState } from 'react'
import { Button, Card, Field, inputCls } from './ui'
import { printLabels } from '../lib/catalog'
import { printDocument } from '../lib/print'
import { bridgeOnline, kickDrawer, listPrinters, setPrinterConfig, usePrinterConfig, type PrinterConfig } from '../lib/printers'

/** Per-PC printer routing: receipts to the 80mm receipt printer (+ cash drawer), barcode labels to the label printer. */
export function PrinterSetup() {
  const cfg = usePrinterConfig()
  const [names, setNames] = useState<string[]>([])
  const [online, setOnline] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const refresh = () => {
    setOnline(null)
    void bridgeOnline().then(async (ok) => {
      setOnline(ok)
      if (ok) setNames((await listPrinters().catch(() => [])).map((p) => p.Name))
    })
  }
  useEffect(refresh, [cfg.bridgeUrl])
  const set = <K extends keyof PrinterConfig>(k: K, v: PrinterConfig[K]) => setPrinterConfig({ ...cfg, [k]: v })
  const pick = (k: 'receiptPrinter' | 'labelPrinter', label: string) => (
    <Field label={label}>
      <input className={inputCls} dir="ltr" list="win-printers" value={cfg[k]} onChange={(e) => set(k, e.target.value)} />
    </Field>
  )
  return (
    <Card className="grid gap-3 p-5 sm:grid-cols-2">
      <h2 className="font-semibold sm:col-span-2">الطابعات (USB على الجهاز ده)</h2>
      <datalist id="win-printers">{names.map((n) => <option key={n} value={n} />)}</datalist>
      {pick('receiptPrinter', 'طابعة الإيصالات 80 مم (XP-Q802K) + درج الكاش')}
      {pick('labelPrinter', 'طابعة ملصقات الباركود (XP-235B)')}
      <p className="text-sm sm:col-span-2" role="status">
        {online === null ? 'جارٍ فحص برنامج الطباعة…' : online
          ? `برنامج الطباعة شغال — ${names.length} طابعة ظاهرة على الجهاز.`
          : 'برنامج الطباعة (print bridge) مش شغال: الطباعة هتفتح نافذة المتصفح وتسأل عن الطابعة.'}
        {' '}<button className="underline" onClick={refresh}>إعادة الفحص</button>
      </p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.openDrawer} onChange={(e) => set('openDrawer', e.target.checked)} /> فتح درج الكاش بعد فاتورة البيع</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.simulate} onChange={(e) => set('simulate', e.target.checked)} /> وضع المحاكاة (بدون طابعات: يعرض الورقة على الشاشة)</label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button onClick={() => void printDocument('تجربة إيصال', '<h1>تجربة إيصال</h1><table><tr><th>الصنف</th><th>السعر</th></tr><tr><td>صنف تجربة</td><td>100.00</td></tr></table><p class="total">الإجمالي: 100.00 جنيه</p>', { footer: 'sale' })}>تجربة إيصال + الدرج</Button>
        <Button onClick={() => void printLabels([{ name: 'صنف تجربة', detail: '', price: '100 EGP', barcode: '2000000000015', copies: 1 }], '50x28')}>تجربة ملصق</Button>
        <Button onClick={() => void kickDrawer().then((ok) => setMsg(ok ? 'اتبعتت إشارة فتح الدرج.' : 'تعذّر فتح الدرج: شغّل برنامج الطباعة.'))}>فتح الدرج فقط</Button>
        {msg && <span className="self-center text-sm text-muted">{msg}</span>}
      </div>
    </Card>
  )
}
