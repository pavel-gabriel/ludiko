import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n/config'
import { buildPrintDocument, printElement } from '@/utils/printElement'

let el: HTMLElement

function stubIframePrint() {
  const print = vi.fn()
  const frames: HTMLIFrameElement[] = []
  const orig = document.body.appendChild.bind(document.body)
  vi.spyOn(document.body, 'appendChild').mockImplementation(((node: Node) => {
    if (node instanceof HTMLIFrameElement) {
      frames.push(node)
      Object.defineProperty(node, 'contentWindow', {
        configurable: true,
        value: { print, focus: vi.fn(), addEventListener: vi.fn(), document: { fonts: { ready: Promise.resolve() } } },
      })
      return node
    }
    return orig(node)
  }) as typeof document.body.appendChild)
  return { print, frames }
}

function blobUrls(url: string) {
  URL.createObjectURL = vi.fn(() => url)
  URL.revokeObjectURL = vi.fn()
}

beforeAll(async () => {
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  document.head.innerHTML = '<link rel="stylesheet" href="/ludiko/assets/app.css"><style>.x{color:red}</style>'
  document.body.innerHTML =
    '<div id="r" class="family-print"><h1 class="family-print-only">Titlu</h1><button class="family-noprint">Tipărește</button>' +
    '<details><summary>Greșeli</summary><p>unu</p></details><ul class="hidden" data-print-expand><li>m1</li></ul></div>'
  el = document.getElementById('r')!
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: undefined })
})

describe('buildPrintDocument', () => {
  it('holds the element, the absolute stylesheets, the title, lang and the print styles', () => {
    const html = buildPrintDocument(el, 'Istoric <Ana>')
    expect(html).toContain('<title>Istoric &lt;Ana&gt;</title>')
    expect(html).toContain('<html lang="ro">')
    expect(html).toMatch(/<link rel="stylesheet" href="http:\/\/[^"]+\/ludiko\/assets\/app\.css">/)
    expect(html).toContain('<style>.x{color:red}</style>')
    expect(html).toContain('class="family-print"')
    expect(html).toContain('.family-noprint{display:none !important}')
    expect(html).toContain('.family-print-only{display:block !important}')
    expect(html).toContain('break-inside:avoid')
    expect(html).toContain('@page{margin:14mm}')
    expect(html).not.toContain('<div id="ludiko-print-bar"') // no instruction bar in the iframe copy
  })

  it('expands collapsed parts and leaves the live page alone', () => {
    const html = buildPrintDocument(el, 't')
    expect(html).toContain('<details open="">')
    expect(html).toMatch(/<ul class="flex flex-col"[^>]*data-print-expand/)
    expect(el.querySelector('details')!.hasAttribute('open')).toBe(false)
    expect(el.querySelector('ul')!.classList.contains('hidden')).toBe(true)
  })

  it('the window copy has the "Distribuie" bar and prints on load', () => {
    const html = buildPrintDocument(el, 't', { withBar: true, autoPrint: true })
    expect(html).toContain('Pentru PDF: apasă Distribuie → Tipărește / Salvează în Fișiere')
    expect(html).toContain('#ludiko-print-bar{display:none !important}') // hidden when printing
    expect(html).toContain('window.print()')
  })
})

describe('printElement', () => {
  it('prints through a hidden iframe once it has loaded', async () => {
    const { print, frames } = stubIframePrint()
    const open = vi.spyOn(window, 'open')
    const done = printElement(el, 'Raport')
    expect(frames).toHaveLength(1)
    expect(frames[0].srcdoc).toContain('<title>Raport</title>')
    expect(frames[0].srcdoc).toContain('class="family-print"')
    expect(frames[0].getAttribute('aria-hidden')).toBe('true')
    frames[0].onload?.(new Event('load'))
    await expect(done).resolves.toBe('iframe')
    expect(print).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
  })

  it('opens the same document in a new window in the iOS home-screen app', async () => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    const { frames } = stubIframePrint()
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    blobUrls('blob:x')
    await expect(printElement(el, 'Raport')).resolves.toBe('window')
    expect(open).toHaveBeenCalledWith('blob:x', '_blank')
    expect(frames).toHaveLength(0)
    const blob = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0][0] as Blob
    const text = await new Promise<string>((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result))
      r.readAsText(blob)
    })
    expect(text).toContain('Distribuie')
    expect(text).toContain('class="family-print"')
  })

  it('treats an iPhone user agent (Safari in a tab) like the window path', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
    })
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    blobUrls('blob:y')
    await expect(printElement(el, 'R')).resolves.toBe('window')
    expect(open).toHaveBeenCalled()
  })

  it('falls back to an .html download when the new window is blocked', async () => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    vi.spyOn(window, 'open').mockReturnValue(null)
    blobUrls('blob:z')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await expect(printElement(el, 'Istoric Ana')).resolves.toBe('download')
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('falls back to the window when the iframe cannot print', async () => {
    const { frames } = stubIframePrint()
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    blobUrls('blob:w')
    const done = printElement(el, 'R')
    Object.defineProperty(frames[0], 'contentWindow', { configurable: true, value: { document: {} } }) // no print()
    frames[0].onload?.(new Event('load'))
    await expect(done).resolves.toBe('window')
    expect(open).toHaveBeenCalled()
  })
})
