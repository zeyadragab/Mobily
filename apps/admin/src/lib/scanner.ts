import { useEffect, useRef } from 'react'

/**
 * Barcode scanners (like the GDA-H11-2D) work as a USB/Bluetooth keyboard: they "type" the code very fast
 * and finish with Enter. Humans never type that fast, so a burst of keys ending in Enter is a scan.
 */
const MAX_GAP_MS = 60 // longest pause between two characters of one scan
const MIN_LENGTH = 4

export class ScanDetector {
  private buf = ''
  private last = 0

  /** Feed one key; returns the scanned code when Enter ends a fast burst, otherwise null. */
  push(key: string, now: number): string | null {
    if (key === 'Enter') {
      const code = this.buf
      this.buf = ''
      return code.length >= MIN_LENGTH ? code : null
    }
    if (key.length !== 1) return null
    if (now - this.last > MAX_GAP_MS) this.buf = ''
    this.last = now
    this.buf += key
    return null
  }

  reset() { this.buf = '' }
}

const isEditable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

/**
 * Calls `onScan` for a scan made while no text field has focus, so the cashier never has to click the
 * search box first. A scan into a focused field is left to that field (it gets the text and the Enter key).
 */
export function useBarcodeScanner(onScan: (code: string) => void, enabled = true) {
  const cb = useRef(onScan)
  useEffect(() => { cb.current = onScan })
  useEffect(() => {
    if (!enabled) return
    const det = new ScanDetector()
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (isEditable(e.target)) { det.reset(); return }
      const code = det.push(e.key, e.timeStamp)
      if (code) { e.preventDefault(); cb.current(normalizeScan(code)) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [enabled])
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
/** A scanner reads as a keyboard, so with the Arabic layout on it can type ٢٠٠٠… instead of 2000…: turn them back into Latin digits. */
export function normalizeScan(code: string) {
  return code
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/[٠-٩۰-۹]/g, (d) => String(AR_DIGITS.includes(d) ? AR_DIGITS.indexOf(d) : FA_DIGITS.indexOf(d)))
    .trim()
}
