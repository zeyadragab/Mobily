import { useEffect, useState } from 'react'

/** Which job goes to which printer. Kept per PC (localStorage): the printers are plugged into one specific computer. */
export type PrintKind = 'receipt' | 'label' | 'doc'
export type PrinterConfig = {
  receiptPrinter: string   // e.g. XP-Q802K (80mm receipt + cash drawer)
  labelPrinter: string     // e.g. XP-235B (barcode labels)
  bridgeUrl: string
  openDrawer: boolean      // pulse the drawer after a sale receipt
  simulate: boolean        // no hardware: show the paper on screen instead
}
const KEY = 'printer-config'
export const DEFAULT_PRINTERS: PrinterConfig = { receiptPrinter: 'XP-Q802K', labelPrinter: 'XP-235B', bridgeUrl: 'http://127.0.0.1:9100', openDrawer: true, simulate: false }

export const getPrinterConfig = (): PrinterConfig => {
  try { return { ...DEFAULT_PRINTERS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_PRINTERS }
}
export const setPrinterConfig = (c: PrinterConfig) => { localStorage.setItem(KEY, JSON.stringify(c)); window.dispatchEvent(new Event('printer-config')) }

export const printerFor = (kind: PrintKind, c = getPrinterConfig()) => (kind === 'label' ? c.labelPrinter : kind === 'receipt' ? c.receiptPrinter : '')

async function call<T>(path: string, init?: RequestInit, c = getPrinterConfig()): Promise<T> {
  const r = await fetch(c.bridgeUrl + path, { ...init, signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json' } })
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${r.status}`)
  return (await r.json()) as T
}
export const bridgeOnline = () => call('/health').then(() => true, () => false)
export const listPrinters = () => call<{ Name: string; PortName: string; PrinterStatus: number }[]>('/printers')
/** Makes `printer` the Windows default so the next silent (kiosk) print goes to it. Returns false when no bridge. */
export const selectPrinter = (printer: string) => call('/default', { method: 'POST', body: JSON.stringify({ printer }) }).then(() => true, () => false)
export const kickDrawer = () => call('/drawer', { method: 'POST', body: JSON.stringify({ printer: getPrinterConfig().receiptPrinter }) }).then(() => true, () => false)

export function usePrinterConfig() {
  const [c, setC] = useState(getPrinterConfig)
  useEffect(() => { const f = () => setC(getPrinterConfig()); window.addEventListener('printer-config', f); return () => window.removeEventListener('printer-config', f) }, [])
  return c
}
