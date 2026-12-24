import { Card, PageHeader } from '../components/ui'

/** Shown in place of a page whose feature is switched off. */
export default function FeatureDisabled({ title, text }: { title: string; text?: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <Card className="mx-auto max-w-lg p-8">
        <div role="status" className="flex flex-col items-center gap-3 text-center">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/10 text-2xl text-muted">
            ⏸
          </span>
          <p className="text-lg font-semibold">هذه الصفحة معطّلة حاليًا</p>
          <p className="text-sm text-muted">{text ?? 'الخاصية دي متوقفة دلوقتي. كلّم المسؤول لو محتاج تشغّلها.'}</p>
        </div>
      </Card>
    </div>
  )
}
