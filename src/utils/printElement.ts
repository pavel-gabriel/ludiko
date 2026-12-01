import i18n from 'i18next'

/**
 * Prints one element of the page as a clean standalone document ("Printează / Salvează PDF").
 *
 * - Default (desktop, Android): a hidden iframe holding only that element, printed once its styles and
 *   fonts are ready. Nothing else of the app is in the document, so there are no blank trailing pages.
 * - iPhone / iPad (Safari and the home-screen app): `print()` is unreliable or missing, so the same
 *   document opens in a new tab with a short "Distribuie → Tipărește / Salvează în Fișiere" bar.
 * - If printing throws or the new tab is blocked: the document is offered as an .html download.
 */
export type PrintMethod = 'iframe' | 'window' | 'download'

const FONT_WAIT_MS = 1500
const CLEANUP_MS = 120_000

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function tr(key: string, fallback: string): string {
  try {
    const v = i18n.t(key)
    return v && v !== key ? v : fallback
  } catch {
    return fallback
  }
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
}

/** iOS home-screen web app: `navigator.standalone` (only iOS has it) or the standalone display mode on iOS */
export function isStandaloneApp(): boolean {
  if (typeof navigator === 'undefined') return false
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true
  try {
    return isIosDevice() && !!window.matchMedia?.('(display-mode: standalone)').matches
  } catch {
    return false
  }
}

const PRINT_CSS = `
html,body{background:#fff !important;color:#000 !important;margin:0}
body{padding:16px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.print-root{max-width:820px;margin:0 auto}
.print-root,.print-root *{box-shadow:none !important}
.family-noprint{display:none !important}
.family-print-only{display:block !important}
.print-root section,.print-root li,.print-root tr,.print-root details{break-inside:avoid;page-break-inside:avoid}
.print-root h1,.print-root h2,.print-root h3{break-after:avoid}
#ludiko-print-bar{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:-16px -16px 16px;padding:10px 16px;background:#fef3c7;color:#000;font:600 14px/1.3 system-ui,-apple-system,sans-serif}
#ludiko-print-bar button{min-height:44px;padding:0 18px;border:0;border-radius:12px;background:#2f7fa8;color:#fff;font:700 15px system-ui,-apple-system,sans-serif}
@page{margin:14mm}
@media print{body{padding:0}#ludiko-print-bar{display:none !important}}
`

/** The page's own styles, with absolute URLs so they resolve in a document of another origin/URL (blob:, srcdoc) */
function collectStyles(): string {
  const out: string[] = []
  document.querySelectorAll('link[rel~="stylesheet"], style').forEach((node) => {
    if (node instanceof HTMLLinkElement) {
      out.push(`<link rel="stylesheet" href="${esc(node.href)}">`)
    } else {
      out.push(node.outerHTML)
    }
  })
  return out.join('\n')
}

export interface PrintDocOptions {
  /** Adds the top bar with the "Distribuie → Tipărește" instruction and a print button (hidden when printing) */
  withBar?: boolean
  /** Window path: call print() once loaded */
  autoPrint?: boolean
}

/** Pure(ish) builder: a standalone HTML document holding a copy of `el`, the page's stylesheets and a print stylesheet */
export function buildPrintDocument(el: HTMLElement, title: string, opts: PrintDocOptions = {}): string {
  const clone = el.cloneNode(true) as HTMLElement
  // collapsed parts that must print (e.g. the list of mistakes)
  clone.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''))
  clone.querySelectorAll('[data-print-expand]').forEach((h) => {
    h.removeAttribute('hidden')
    h.classList.remove('hidden')
    h.classList.add('flex', 'flex-col')
  })
  const lang = (i18n.language || document.documentElement.lang || 'ro').slice(0, 2)
  const hint = tr('print.pdfHint', 'Pentru PDF: apasă Distribuie → Tipărește / Salvează în Fișiere')
  const again = tr('print.printAgain', 'Tipărește')
  const bar = opts.withBar
    ? `<div id="ludiko-print-bar" role="note"><span>${esc(hint)}</span><button type="button" onclick="window.print()">${esc(again)}</button></div>`
    : ''
  const auto = opts.autoPrint
    ? `<script>window.addEventListener('load',function(){var go=function(){try{window.focus();window.print()}catch(e){}};` +
      `if(document.fonts&&document.fonts.ready){Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,${FONT_WAIT_MS})})]).then(go)}else{go()}});</script>`
    : ''
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${esc(document.baseURI)}">
<title>${esc(title)}</title>
${collectStyles()}
<style>${PRINT_CSS}</style>
</head>
<body>
${bar}
<div class="print-root">${clone.outerHTML}</div>
${auto}
</body>
</html>`
}

function waitForFonts(doc: Document): Promise<void> {
  const ready = doc.fonts?.ready
  if (!ready) return Promise.resolve()
  return Promise.race([ready.then(() => undefined), new Promise<void>((r) => setTimeout(r, FONT_WAIT_MS))])
}

function printViaIframe(html: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1
    iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none'
    let done = false
    const cleanup = () => {
      if (done) return
      done = true
      iframe.remove()
    }
    iframe.onload = () => {
      const win = iframe.contentWindow
      if (!win || typeof win.print !== 'function') {
        cleanup()
        reject(new Error('print unavailable'))
        return
      }
      void waitForFonts(win.document).then(() => {
        try {
          win.addEventListener('afterprint', cleanup)
          win.focus()
          win.print()
          setTimeout(cleanup, CLEANUP_MS)
          resolve()
        } catch (e) {
          cleanup()
          reject(e)
        }
      })
    }
    iframe.srcdoc = html
    document.body.appendChild(iframe)
  })
}

function download(html: string, title: string) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'raport'}.html`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Must run synchronously inside the click handler, or the new tab is blocked */
function openWindow(el: HTMLElement, title: string): PrintMethod {
  const html = buildPrintDocument(el, title, { withBar: true, autoPrint: true })
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const w = window.open(url, '_blank')
  if (w) {
    setTimeout(() => URL.revokeObjectURL(url), 300_000)
    return 'window'
  }
  URL.revokeObjectURL(url)
  download(html, title)
  return 'download'
}

export function printElement(el: HTMLElement | null, title: string): Promise<PrintMethod> {
  if (!el) return Promise.reject(new Error('nothing to print'))
  if (isStandaloneApp() || isIosDevice()) {
    try {
      return Promise.resolve(openWindow(el, title))
    } catch (e) {
      return Promise.reject(e)
    }
  }
  const html = buildPrintDocument(el, title)
  return printViaIframe(html).then(
    () => 'iframe' as const,
    () => {
      // printing is unavailable or threw: new tab (may be blocked after the async wait), else a download
      try {
        return openWindow(el, title)
      } catch {
        download(html, title)
        return 'download' as const
      }
    },
  )
}
