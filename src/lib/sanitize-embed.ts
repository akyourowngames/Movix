import { buildEmbedAssetUrl } from './embed-hosts'

interface Attribute {
  name: string
  lowerName: string
  value: string | null
  valueStart: number
  valueEnd: number
  quote: '"' | "'" | ''
}

interface Tag {
  start: number
  end: number
  name: string
  lowerName: string
  closing: boolean
  selfClosing: boolean
  attrs: Attribute[]
}

const isLetter = (char: string) => (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z')
const isSpace = (char: string) => char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f'

function parseTag(html: string, start: number): Tag | null {
  let i = start + 1
  const closing = html[i] === '/'
  if (closing) i += 1
  const nameStart = i
  while (i < html.length && !isSpace(html[i]) && html[i] !== '>' && html[i] !== '/') i += 1
  if (i === nameStart) return null

  const name = html.slice(nameStart, i)
  if (!closing && !isLetter(name[0])) return null
  const attrs: Attribute[] = []
  let selfClosing = false

  while (i < html.length) {
    while (i < html.length && isSpace(html[i])) i += 1
    if (i >= html.length) break
    if (html[i] === '>') {
      i += 1
      return { start, end: i, name, lowerName: name.toLowerCase(), closing, selfClosing, attrs }
    }
    if (html[i] === '/' && html[i + 1] === '>') {
      selfClosing = true
      i += 2
      return { start, end: i, name, lowerName: name.toLowerCase(), closing, selfClosing, attrs }
    }
    if (html[i] === '/') {
      i += 1
      continue
    }

    const attrStart = i
    while (i < html.length && !isSpace(html[i]) && html[i] !== '=' && html[i] !== '>' && html[i] !== '/') i += 1
    if (i === attrStart) {
      i += 1
      continue
    }
    const attrName = html.slice(attrStart, i)
    let j = i
    while (j < html.length && isSpace(html[j])) j += 1
    let value: string | null = null
    let valueStart = i
    let valueEnd = i
    let quote: Attribute['quote'] = ''
    if (html[j] === '=') {
      j += 1
      while (j < html.length && isSpace(html[j])) j += 1
      if (j < html.length && (html[j] === '"' || html[j] === "'")) {
        quote = html[j] as '"' | "'"
        j += 1
        valueStart = j
        while (j < html.length && html[j] !== quote) j += 1
        valueEnd = j
        value = html.slice(valueStart, valueEnd)
        if (j < html.length) j += 1
      } else {
        valueStart = j
        while (j < html.length && !isSpace(html[j]) && html[j] !== '>') j += 1
        valueEnd = j
        value = html.slice(valueStart, valueEnd)
      }
      i = j
    }
    attrs.push({ name: attrName, lowerName: attrName.toLowerCase(), value, valueStart, valueEnd, quote })
  }

  return { start, end: html.length, name, lowerName: name.toLowerCase(), closing, selfClosing, attrs }
}

const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title'])

function tokenize(html: string): Tag[] {
  const tags: Tag[] = []
  const lower = html.toLowerCase()
  let i = 0
  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt < 0) break
    i = lt
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4)
      i = end < 0 ? html.length : end + 3
      continue
    }
    if (html.startsWith('<![CDATA[', i)) {
      const end = html.indexOf(']]>', i + 9)
      i = end < 0 ? html.length : end + 3
      continue
    }
    const next = html[i + 1]
    if (next === '!' || next === '?' || next === undefined) {
      const end = html.indexOf('>', i + 2)
      i = end < 0 ? html.length : end + 1
      continue
    }
    if (next === '/' || isLetter(next)) {
      const tag = parseTag(html, i)
      if (tag) {
        tags.push(tag)
        i = tag.end
        if (!tag.closing && !tag.selfClosing && RAW_TEXT_TAGS.has(tag.lowerName)) {
          const close = findRawEnd(html, lower, tag.end, tag.lowerName)
          if (!close) {
            i = html.length
            break
          }
          const closeTag = parseTag(html, close.start)
          if (closeTag) tags.push(closeTag)
          i = close.end
        }
        continue
      }
    }
    i += 1
  }
  return tags
}

interface ElementSpan {
  start: number
  end: number
  open: Tag
  close: Tag | null
  innerStart: number
  innerEnd: number
}

function findRawEnd(html: string, lower: string, from: number, tagName: string): { start: number; end: number } | null {
  const needle = `</${tagName}`
  let i = from
  while (i < html.length) {
    const at = lower.indexOf(needle, i)
    if (at < 0) return null
    const after = lower[at + needle.length]
    if (after === undefined || isSpace(after) || after === '>' || after === '/') {
      const gt = html.indexOf('>', at + needle.length)
      if (gt < 0) return null
      return { start: at, end: gt + 1 }
    }
    i = at + needle.length
  }
  return null
}

function elements(html: string, tags: Tag[], name: string): ElementSpan[] {
  const lower = html.toLowerCase()
  const spans: ElementSpan[] = []
  for (const tag of tags) {
    if (tag.closing || tag.lowerName !== name) continue
    if (tag.selfClosing) {
      spans.push({ start: tag.start, end: tag.end, open: tag, close: null, innerStart: tag.end, innerEnd: tag.end })
      continue
    }
    const close = findRawEnd(html, lower, tag.end, name)
    if (!close) {
      spans.push({ start: tag.start, end: html.length, open: tag, close: null, innerStart: tag.end, innerEnd: html.length })
      continue
    }
    const closeTag = tags.find((candidate) => candidate.closing && candidate.start === close.start)
      ?? null
    spans.push({
      start: tag.start,
      end: close.end,
      open: tag,
      close: closeTag,
      innerStart: tag.end,
      innerEnd: close.start,
    })
  }
  return spans
}

function applyRemovals(html: string, removals: Array<{ start: number; end: number }>): string {
  if (!removals.length) return html
  const sorted = [...removals].sort((a, b) => a.start - b.start)
  let out = ''
  let cursor = 0
  for (const span of sorted) {
    if (span.start < cursor) continue
    out += html.slice(cursor, span.start)
    cursor = span.end
  }
  return out + html.slice(cursor)
}

function getAttr(tag: Tag, name: string): Attribute | undefined {
  return tag.attrs.find((attr) => attr.lowerName === name)
}

const AD_FRAGMENTS = [
  'popads',
  'popcash',
  'adsterra',
  'propellerads',
  'googlesyndication',
  'doubleclick',
  'histats',
  'yandex',
  'mgid',
  'revcontent',
  'pushnami',
  'monetag',
  'onclickads',
  'adcash',
]

function hasAdToken(value: string): boolean {
  return /(^|[\s_-])ads?($|[\s_-])/i.test(value)
}

function isAdScript(html: string, span: ElementSpan): boolean {
  const tag = span.open
  if (getAttr(tag, 'data-ad') !== undefined) return true
  const identity = `${getAttr(tag, 'id')?.value || ''} ${getAttr(tag, 'class')?.value || ''}`
  if (identity.trim() && identity.split(/\s+/).some(hasAdToken)) return true
  const src = (getAttr(tag, 'src')?.value || '').toLowerCase()
  const body = span.innerStart < span.innerEnd ? html.slice(span.innerStart, span.innerEnd).toLowerCase() : ''
  return AD_FRAGMENTS.some((fragment) => src.includes(fragment) || body.includes(fragment))
}

export function stripAdScripts(html: string): string {
  const tags = tokenize(html)
  const removals = elements(html, tags, 'script')
    .filter((span) => isAdScript(html, span))
    .map((span) => ({ start: span.start, end: span.end }))
  return applyRemovals(html, removals)
}

export function stripMetaCsp(html: string): string {
  const tags = tokenize(html)
  const removals = tags
    .filter((tag) => !tag.closing && tag.lowerName === 'meta')
    .filter((tag) => {
      const equiv = (getAttr(tag, 'http-equiv')?.value || '').trim().toLowerCase()
      return equiv === 'content-security-policy' || equiv === 'refresh'
    })
    .map((tag) => ({ start: tag.start, end: tag.end }))
  return applyRemovals(html, removals)
}

function stripFrameAncestorsFromCsp(csp: string): string {
  const directives = csp.split(';').map((part) => part.trim()).filter(Boolean)
  return directives
    .filter((directive) => !/^frame-ancestors(?:\s|$)/i.test(directive))
    .join('; ')
}

export function stripFrameAncestors(html: string): string {
  const tags = tokenize(html)
  const changes: Array<{ start: number; end: number; text: string }> = []
  for (const tag of tags) {
    if (tag.closing || tag.lowerName !== 'meta') continue
    if ((getAttr(tag, 'http-equiv')?.value || '').trim().toLowerCase() !== 'content-security-policy') continue
    const content = getAttr(tag, 'content')
    if (!content || content.value === null || !/frame-ancestors/i.test(content.value)) continue
    const next = stripFrameAncestorsFromCsp(content.value)
    changes.push({
      start: content.valueStart,
      end: content.valueEnd,
      text: next.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
    })
  }
  if (!changes.length) return html
  changes.sort((a, b) => b.start - a.start)
  let out = html
  for (const change of changes) out = `${out.slice(0, change.start)}${change.text}${out.slice(change.end)}`
  return out
}

export function dedupeBase(html: string): string {
  return applyRemovals(
    html,
    tokenize(html)
      .filter((tag) => !tag.closing && tag.lowerName === 'base')
      .map((tag) => ({ start: tag.start, end: tag.end }))
  )
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function findHeadInsert(html: string, tags: Tag[]): { index: number; prefix: string; suffix: string } | null {
  const head = tags.find((tag) => !tag.closing && tag.lowerName === 'head')
  if (head) return { index: head.end, prefix: '', suffix: '' }
  const htmlTag = tags.find((tag) => !tag.closing && tag.lowerName === 'html')
  if (htmlTag) return { index: htmlTag.end, prefix: '<head>', suffix: '</head>' }
  return null
}

function injectHeadContent(html: string, content: string): string {
  const tags = tokenize(html)
  const place = findHeadInsert(html, tags)
  if (place) return `${html.slice(0, place.index)}${place.prefix}${content}${place.suffix}${html.slice(place.index)}`
  return `<!doctype html><html><head>${content}</head><body>${html}</body></html>`
}

export function injectBase(html: string, upstreamUrl: string): string {
  return injectHeadContent(html, `<base href="${escapeAttr(upstreamUrl)}">`)
}

export const EMBED_SHIELD_SCRIPT = `(function () {
  var sent = 0;
  var clean = function (value) { return String(value == null ? '' : value).slice(0, 1024); };
  var emit = function (url, kind) {
    if (sent >= 100) return;
    sent += 1;
    try { parent.postMessage({ t: 'embed-blocked', kind: clean(kind || 'window.open'), url: clean(url) }, '*'); } catch (e) {}
  };
  var fakeWin = function (url, kind) {
    emit(url, kind);
    return {
      closed: false,
      focus: function () {},
      blur: function () {},
      close: function () {},
      location: {
        href: url,
        assign: function (u) { emit(u, 'assign'); }
      },
      document: { write: function () {}, close: function () {} },
      opener: null
    };
  };
  var open = function (url) { return fakeWin(url, 'window.open'); };
  try {
    Object.defineProperty(window, 'open', { value: open, writable: false, configurable: false });
  } catch (e) {
    window.open = open;
  }
  window.alert = function () {};
  window.confirm = function () { return true; };

  var anchorOf = function (event) {
    var target = event.target;
    return target && target.closest ? target.closest('a[href]') : null;
  };
  var isExternal = function (href) {
    return Boolean(href) && href.charAt(0) !== '#' && !/^\\s*(javascript|data|blob):/i.test(href);
  };
  var blocksClick = function (anchor, event) {
    if (!isExternal(anchor.href)) return false;
    var target = (anchor.getAttribute('target') || '').toLowerCase();
    return target === '_blank' || event.metaKey || event.ctrlKey || event.shiftKey;
  };

  document.addEventListener('click', function (event) {
    var anchor = anchorOf(event);
    if (!anchor || !blocksClick(anchor, event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    fakeWin(anchor.href, 'anchor');
  }, true);

  document.addEventListener('auxclick', function (event) {
    if (event.button !== 1) return;
    var anchor = anchorOf(event);
    if (!anchor) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    emit(anchor.href, 'middle-click');
  }, true);

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || !form.getAttribute) return;
    if ((form.getAttribute('target') || '').toLowerCase() !== '_blank') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    emit(form.action || '', 'form');
  }, true);

  __TOP_NAV__
  var markReady = function () {
    if (document.body) document.body.classList.add('player-ready');
  };
  var scheduleReady = function () {
    if (window.requestAnimationFrame) window.requestAnimationFrame(markReady);
    else setTimeout(markReady, 16);
  };
  if (document.readyState === 'complete') scheduleReady();
  else window.addEventListener('load', scheduleReady);
  setTimeout(markReady, 8000);
})();`

function shieldSource(blockTopNav: boolean): string {
  const guard = blockTopNav
    ? `window.addEventListener('beforeunload', function () {
    try { parent.postMessage({ t: 'embed-nav', url: clean(location.href) }, '*'); } catch (e) {}
  });`
    : ''
  return EMBED_SHIELD_SCRIPT.replace('  __TOP_NAV__', guard ? `  ${guard}` : '')
}

export function injectShield(html: string, blockTopNav = false): string {
  const script = `<script data-embed-shield>${shieldSource(blockTopNav)}</script>`
  const tags = tokenize(html)
  const base = tags.find((tag) => !tag.closing && tag.lowerName === 'base')
  if (base) return `${html.slice(0, base.end)}${script}${html.slice(base.end)}`
  return injectHeadContent(html, script)
}

function decodeAttr(value: string): string {
  return value
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

function rewriteCandidates(html: string, upstreamUrl: string): string {
  const upstream = new URL(upstreamUrl)
  const base = `${upstream.protocol}//${upstream.host}`
  const ownHost = upstream.hostname
  const resolve = (raw: string): string | null => {
    const value = decodeAttr(raw).trim()
    if (!value || value.startsWith('#') || /^(data|blob|javascript|about|mailto|tel):/i.test(value)) return null
    if (value.startsWith('/api/embed')) return null
    let resolved: URL
    try {
      resolved = new URL(value, upstreamUrl)
    } catch {
      return null
    }
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null
    if (resolved.username || resolved.password) return null
    const host = resolved.hostname.toLowerCase()
    if (host !== ownHost && !host.endsWith(`.${ownHost}`)) return null
    return buildEmbedAssetUrl(resolved.href)
  }

  const tags = tokenize(html)
  const replacements: Array<{ start: number; end: number; text: string }> = []
  for (const tag of tags) {
    if (tag.closing) continue
    if (tag.lowerName === 'iframe' || tag.lowerName === 'frame' || tag.lowerName === 'object' || tag.lowerName === 'embed') continue
    for (const attr of tag.attrs) {
      if (attr.value === null) continue
      const name = attr.lowerName
      const eligible =
        name === 'src' ||
        name === 'poster' ||
        name === 'srcset' ||
        (name === 'href' && tag.lowerName === 'link')
      if (!eligible) continue
      let next: string | null = null
      if (name === 'srcset') {
        const parts: string[] = []
        let cursor = 0
        const source = attr.value
        while (cursor < source.length) {
          while (cursor < source.length && (isSpace(source[cursor]) || source[cursor] === ',')) cursor += 1
          if (cursor >= source.length) break
          const urlStart = cursor
          const isData = source.slice(cursor, cursor + 5).toLowerCase() === 'data:'
          while (cursor < source.length && !isSpace(source[cursor]) && (isData || source[cursor] !== ',')) cursor += 1
          const url = source.slice(urlStart, cursor)
          const descriptorStart = cursor
          while (cursor < source.length && source[cursor] !== ',') cursor += 1
          const descriptor = source.slice(descriptorStart, cursor).trim()
          const rewritten = isData ? null : resolve(url)
          parts.push(rewritten ? `${rewritten}${descriptor ? ` ${descriptor}` : ''}` : `${url}${descriptor ? ` ${descriptor}` : ''}`)
          if (source[cursor] === ',') cursor += 1
        }
        next = parts.join(', ')
      } else {
        next = resolve(attr.value)
      }
      if (!next || next === attr.value) continue
      const escaped = escapeAttr(next)
      const text = attr.quote ? escaped : `"${escaped}"`
      replacements.push({ start: attr.quote ? attr.valueStart : attr.valueStart, end: attr.valueEnd, text })
    }
  }
  if (!replacements.length) return html
  replacements.sort((a, b) => b.start - a.start)
  let out = html
  for (const replacement of replacements) {
    out = `${out.slice(0, replacement.start)}${replacement.text}${out.slice(replacement.end)}`
  }
  void base
  return out
}

export function rewriteAssets(html: string, upstreamUrl: string): string {
  return rewriteCandidates(html, upstreamUrl)
}

const OVERLAY_STYLE = `<style data-embed-overlay-guard>body:not(.player-ready) [class*="popup"], body:not(.player-ready) [id*="popup"], body:not(.player-ready) [class*="overlay-ad"], body:not(.player-ready) [id*="ad-overlay"], body:not(.player-ready) [class*="interstitial"] { display: none !important; }</style>`

export function killOverlays(html: string): string {
  const lower = html.toLowerCase()
  const bodyClose = lower.lastIndexOf('</body')
  if (bodyClose >= 0) return `${html.slice(0, bodyClose)}${OVERLAY_STYLE}${html.slice(bodyClose)}`
  return `${html}${OVERLAY_STYLE}`
}

export interface SanitizerOptions {
  rewriteAssets?: boolean
  blockTopNav?: boolean
}

export function sanitizeEmbedHtml(html: string, upstreamUrl: string, options: SanitizerOptions = {}): string {
  let out = dedupeBase(html)
  out = stripFrameAncestors(out)
  out = stripMetaCsp(out)
  out = stripAdScripts(out)
  if (options.rewriteAssets) out = rewriteAssets(out, upstreamUrl)
  out = injectBase(out, upstreamUrl)
  out = injectShield(out, options.blockTopNav)
  out = killOverlays(out)
  return out
}
