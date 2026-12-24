import { useEffect } from 'react'

// Live thousands-separator preview for every numeric input. The input's own value is
// never touched (forms parse the raw string), a small bubble above the field shows 1,000.

const isNumeric = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement &&
  (el.type === 'number' || el.inputMode === 'decimal' || el.inputMode === 'numeric')

const AR = '٠١٢٣٤٥٦٧٨٩'

function pretty(raw: string): string | null {
  const v = raw.replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).replace(/[٫]/g, '.').replace(/[,٬\s]/g, '')
  if (!/^-?\d*\.?\d*$/.test(v) || !/\d/.test(v)) return null
  const neg = v.startsWith('-')
  const [whole = '', frac] = v.replace('-', '').split('.')
  const w = (whole || '0').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}${w}${frac !== undefined ? `.${frac}` : ''}`
}

export function useNumberPreview() {
  useEffect(() => {
    const tip = document.createElement('div')
    tip.setAttribute('aria-hidden', 'true')
    tip.style.cssText =
      'position:fixed;z-index:99999;pointer-events:none;display:none;padding:2px 10px;border-radius:8px;' +
      'background:#0f172a;color:#fff;font:600 13px/1.6 system-ui,sans-serif;direction:ltr;box-shadow:0 4px 14px rgba(0,0,0,.25)'
    // A manual popover lives in the browser's top layer, so it shows above modal <dialog>s too.
    tip.setAttribute('popover', 'manual')
    tip.style.inset = 'auto'
    tip.style.margin = '0'
    tip.style.border = '0'
    tip.style.overflow = 'visible'
    document.body.appendChild(tip)
    let current: HTMLInputElement | null = null
    const setOpen = (open: boolean) => {
      try {
        if (open && !tip.matches(':popover-open')) tip.showPopover()
        if (!open && tip.matches(':popover-open')) tip.hidePopover()
      } catch { /* popover API unsupported: fall back to plain fixed element */ }
    }

    const update = () => {
      if (!current || !document.contains(current)) { tip.style.display = 'none'; setOpen(false); return }
      const text = pretty(current.value)
      if (!text || text === current.value.trim()) { tip.style.display = 'none'; setOpen(false); return }
      const r = current.getBoundingClientRect()
      tip.textContent = text
      tip.style.display = 'block'
      setOpen(true)
      const h = tip.offsetHeight
      tip.style.left = `${Math.max(4, r.left)}px`
      tip.style.top = `${r.top - h - 4 < 4 ? r.bottom + 4 : r.top - h - 4}px`
    }
    const onFocus = (e: FocusEvent) => { if (isNumeric(e.target)) { setOpen(false); current = e.target; update() } }
    const onBlur = (e: FocusEvent) => { if (e.target === current) { current = null; update() } }
    const onInput = (e: Event) => { if (e.target === current) update() }

    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    document.addEventListener('input', onInput)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
      document.removeEventListener('input', onInput)
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      tip.remove()
    }
  }, [])
}
