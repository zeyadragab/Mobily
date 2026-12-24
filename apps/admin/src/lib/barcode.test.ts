import { describe, expect, it } from 'vitest'
import { code128Bits, code128Values, groupLabelsBySize, isEan13 } from './catalog'
import { ScanDetector, normalizeScan } from './scanner'
import { isInstapay } from './accounts'

describe('Code 128', () => {
  it('uses Set C for even digit codes: start C, pairs, check, stop', () => {
    // check = (105 + 30*1 + 1*2 + 1*3 + 33*4) % 103 = 272 % 103 = 66
    expect(code128Values('30010133')).toEqual([105, 30, 1, 1, 33, 66, 106])
  })
  it('switches to Set B then C for odd digit codes', () => {
    expect(code128Values('123456789')!.slice(0, 3)).toEqual([104, 17, 99])
  })
  it('uses Set B for text SKUs and rejects unsupported characters', () => {
    expect(code128Values('AB-1')![0]).toBe(104)
    expect(code128Values('سلام')).toBeNull()
    expect(code128Values('')).toBeNull()
  })
  it('every symbol is 11 modules wide and the stop is 13', () => {
    const v = code128Values('IPH-15-BLK')!
    expect(code128Bits('IPH-15-BLK')!.length).toBe((v.length - 1) * 11 + 13)
  })
})

describe('EAN-13 check', () => {
  it('accepts the generated in-store format', () => {
    expect(isEan13('2000000000008')).toBe(true)
    expect(isEan13('2000000000009')).toBe(false)
  })
})

describe('ScanDetector', () => {
  const type = (d: ScanDetector, s: string, t0: number, gap: number) => {
    let out: string | null = null
    ;[...s].forEach((c, i) => { out = d.push(c, t0 + i * gap) })
    return out ?? d.push('Enter', t0 + s.length * gap)
  }
  it('accepts a fast burst ending with Enter', () => {
    expect(type(new ScanDetector(), '30010133', 1000, 8)).toBe('30010133')
  })
  it('ignores slow human typing', () => {
    expect(type(new ScanDetector(), '30010133', 1000, 200)).toBeNull()
  })
  it('ignores very short input', () => {
    expect(type(new ScanDetector(), '12', 1000, 5)).toBeNull()
  })
})

describe('groupLabelsBySize', () => {
  it('uses the category size, falls back to the page size, keeps order', () => {
    const g = groupLabelsBySize([{ id: 1, size: '38x25' }, { id: 2, size: null }, { id: 3, size: undefined }, { id: 4, size: '38x25' }, { id: 5, size: 'bogus' }], '50x28')
    expect(g.map((x) => [x.size, x.items.map((i) => i.id)])).toEqual([['38x25', [1, 4]], ['50x28', [2, 3, 5]]])
  })
})

describe('isInstapay', () => {
  it('recognises InstaPay account names in either language', () => {
    for (const n of ['InstaPay', 'insta pay', 'Insta-Pay البنك الأهلي', 'انستا باي', 'إنستاباي']) expect(isInstapay({ name: n })).toBe(true)
    for (const n of ['فودافون كاش', 'ماكينة فيزا', 'Pay Point']) expect(isInstapay({ name: n })).toBe(false)
  })
})

describe('normalizeScan', () => {
  it('turns Arabic-Indic digits typed under the Arabic layout back into Latin digits', () => {
    expect(normalizeScan('٢٠٠٠٠٠٠٠٠٠٠٢٢')).toBe('2000000000022')
    expect(normalizeScan(' ۱۲۳۴ ')).toBe('1234')
    expect(normalizeScan('IPH-15')).toBe('IPH-15')
  })
})
