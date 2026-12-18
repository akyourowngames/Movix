import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'

import {
  dedupeBase,
  injectBase,
  injectShield,
  killOverlays,
  rewriteAssets,
  sanitizeEmbedHtml,
  stripAdScripts,
  stripFrameAncestors,
  stripMetaCsp,
} from '../src/lib/sanitize-embed.ts'
import { isAllowedHost, parseEmbedTarget } from '../src/lib/embed-hosts.ts'

const UP = 'https://vidsrc.sh/embed/movie/tt123'

test('stripAdScripts removes matching, attribute and token-identified scripts only', () => {
  const html = `
    <script src="https://cdn.popads.net/pop.js"></script>
    <script>window.player = 1;</script>
    <script src="https://cdn.googlesyndication.com/popads.js"></script>
    <script data-cfasync="false" src="https://player.example/loader.js"></script>
    <script class="header">var headerStillRuns = 1</script>
    <script id="ad-slot">bad()</script>
    <script data-ad>bad()</script>
    <script>var markup = "<div>not a tag</div>";</script>`
  const out = stripAdScripts(html)
  assert.ok(!out.includes('popads.net'))
  assert.ok(!out.includes('googlesyndication'))
  assert.ok(!out.includes('ad-slot'))
  assert.ok(!out.includes('data-ad'))
  assert.ok(out.includes('window.player = 1'))
  assert.ok(out.includes('data-cfasync="false"'))
  assert.ok(out.includes('headerStillRuns'))
  assert.ok(out.includes('var markup = "<div>not a tag</div>"'))
  assert.ok(out.indexOf('window.player') < out.indexOf('headerStillRuns'))
})

test('stripAdScripts removes an unclosed ad script without touching prior scripts', () => {
  const out = stripAdScripts('<script>ok()</script><script src="https://adsterra.com/x.js">tail')
  assert.equal(out, '<script>ok()</script>')
})

test('stripMetaCsp and stripFrameAncestors handle CSP and refresh', () => {
  const html = '<head><meta http-equiv="Content-Security-Policy" content="default-src *; frame-ancestors https://evil.test; img-src data:"><meta http-equiv="refresh" content="0;url=https://evil.test"><meta name="x" content="y"></head>'
  const kept = stripMetaCsp(html)
  assert.ok(!kept.includes('Content-Security-Policy'))
  assert.ok(!kept.includes('refresh'))
  assert.ok(kept.includes('name="x"'))
  assert.equal(
    stripFrameAncestors('<meta http-equiv="content-security-policy" content="default-src *; frame-ancestors https://a.test; img-src data:">'),
    '<meta http-equiv="content-security-policy" content="default-src *; img-src data:">'
  )
})

test('dedupeBase removes nested bases and injectBase places one escaped base after head', () => {
  const html = '<html><head><base href="https://a/"><base href="https://b/"></head><body></body></html>'
  assert.equal(dedupeBase(html), '<html><head></head><body></body></html>')
  const injected = injectBase(dedupeBase(html), 'https://up.test/e?a=1&b="x"')
  assert.equal(injected.match(/<base/g)?.length, 1)
  assert.ok(injected.startsWith('<html><head><base href="https://up.test/e?a=1&amp;b=&quot;x&quot;">'))
  const wrapped = injectBase('<p>hi</p>', UP)
  assert.ok(wrapped.includes('<head><base href="https://vidsrc.sh/embed/movie/tt123"></head><body><p>hi</p>'))
})

test('sanitize pipeline puts base, shield, then every player script', () => {
  const html = '<!doctype html><html><head><title>x</title><script src="/loader.js"></script></head><body><script>start()</script></body></html>'
  const out = sanitizeEmbedHtml(html, UP)
  const base = out.indexOf('<base ')
  const shield = out.indexOf('<script data-embed-shield>')
  const loader = out.indexOf('<script src="/loader.js">')
  const start = out.indexOf('<script>start()')
  assert.ok(base > 0 && shield > base && loader > shield && start > loader)
  assert.equal(out.match(/<base/g)?.length, 1)
  assert.ok(!out.includes('</script></script>'))
})

test('rewriteAssets rewrites only upstream subresources', () => {
  const html = [
    '<img src="/img/a.png" srcset="a.png 1x, data:image/png;base64,AA 2x">',
    '<link rel="stylesheet" href="../site.css"><a href="/watch/next">next</a>',
    '<iframe src="/nested"></iframe><img src="blob:https://vidsrc.sh/x">',
    '<img src="/api/embed-asset?u=x"><source src="https://cdn.vidsrc.sh/v.mp4">',
    '<div poster="https://other.test/p.jpg">',
  ].join('')
  const out = rewriteAssets(html, UP)
  assert.ok(out.includes('src="/api/embed-asset?u=https%3A%2F%2Fvidsrc.sh%2Fimg%2Fa.png"'))
  assert.ok(out.includes('srcset="/api/embed-asset?u=https%3A%2F%2Fvidsrc.sh%2Fembed%2Fmovie%2Fa.png 1x, data:image/png;base64,AA 2x"'))
  assert.ok(out.includes('href="/api/embed-asset?u=https%3A%2F%2Fvidsrc.sh%2Fembed%2Fsite.css"'))
  assert.ok(out.includes('<a href="/watch/next">'))
  assert.ok(out.includes('<iframe src="/nested">'))
  assert.ok(out.includes('blob:https://vidsrc.sh/x'))
  assert.ok(out.includes('src="/api/embed-asset?u=x"'))
  assert.ok(out.includes('src="/api/embed-asset?u=https%3A%2F%2Fcdn.vidsrc.sh%2Fv.mp4"'))
  assert.ok(out.includes('poster="https://other.test/p.jpg"'))
})

test('killOverlays appends scoped CSS before body close', () => {
  const out = killOverlays('<body><div></div></body>')
  assert.ok(out.indexOf('<style data-embed-overlay-guard>') < out.indexOf('</body>'))
  assert.ok(out.includes('body:not(.player-ready) [class*="popup"]'))
})

function runShield(blockTopNav = false) {
  const html = injectShield('<html><head></head><body></body></html>', blockTopNav)
  const match = html.match(/<script data-embed-shield>([\s\S]*?)<\/script>/)
  assert.ok(match)
  const messages: unknown[] = []
  const docListeners: Record<string, Array<(event: any) => void>> = {}
  const winListeners: Record<string, Array<(event: any) => void>> = {}
  const classList = { values: [] as string[], add(value: string) { this.values.push(value) } }
  const window: Record<string, any> = {
    addEventListener(name: string, fn: (event: any) => void) { (winListeners[name] ||= []).push(fn) },
    requestAnimationFrame(fn: () => void) { fn() },
  }
  const document = {
    readyState: 'complete',
    body: { classList },
    addEventListener(name: string, fn: (event: any) => void) { (docListeners[name] ||= []).push(fn) },
  }
  const context = vm.createContext({
    window,
    document,
    parent: { postMessage: (message: unknown) => messages.push(message) },
    location: { href: UP },
    setTimeout: () => 0,
    Object,
    String,
    Boolean,
  })
  vm.runInContext(match[1], context)
  return { context, window, docListeners, winListeners, messages, classList }
}

test('shield blocks window.open, anchor clicks, modifiers and middle-click', () => {
  const { context, window, docListeners, messages, classList } = runShield()
  window.open('https://ad.test/1')
  assert.equal(messages.length, 1)
  assert.equal((messages[0] as any).kind, 'window.open')
  assert.throws(() => vm.runInContext("'use strict'; window.open = function () {}", context))

  const anchor = { href: 'https://ad.test/click', getAttribute: (name: string) => (name === 'target' ? '_blank' : null) }
  const makeEvent = (overrides: Record<string, unknown>) => ({
    target: { closest: () => anchor },
    preventDefault() { this.defaultPrevented = true },
    stopImmediatePropagation() { this.stopped = true },
    defaultPrevented: false,
    stopped: false,
    ...overrides,
  })
  const click = makeEvent({ metaKey: false, ctrlKey: false, shiftKey: false })
  docListeners.click[0](click)
  assert.ok(click.defaultPrevented && click.stopped)
  assert.equal((messages.at(-1) as any).kind, 'anchor')

  const ctrl = makeEvent({ metaKey: false, ctrlKey: true, shiftKey: false })
  anchor.getAttribute = () => null
  docListeners.click[0](ctrl)
  assert.ok(ctrl.defaultPrevented)

  const middle = makeEvent({ button: 1 })
  docListeners.auxclick[0](middle)
  assert.ok(middle.defaultPrevented && middle.stopped)
  assert.equal((messages.at(-1) as any).kind, 'middle-click')
  assert.deepEqual(classList.values, ['player-ready'])
})

test('blockTopNav adds beforeunload reporting', () => {
  const off = runShield(false)
  assert.equal(off.winListeners.beforeunload, undefined)
  const on = runShield(true)
  assert.equal(on.winListeners.beforeunload.length, 1)
  on.winListeners.beforeunload[0]({})
  assert.equal((on.messages.at(-1) as any).t, 'embed-nav')
})

test('host validation uses dot boundaries and rejects unsafe URLs', () => {
  assert.ok(isAllowedHost('vidsrc.sh'))
  assert.ok(isAllowedHost('cdn.vidsrc.sh'))
  assert.ok(!isAllowedHost('notvidsrc.sh'))
  assert.ok(!isAllowedHost('vidsrc.sh.evil.test'))
  assert.ok(parseEmbedTarget('https://vidsrc.sh/embed/movie/1'))
  assert.equal(parseEmbedTarget('http://vidsrc.sh/embed'), null)
  assert.equal(parseEmbedTarget('https://user:pass@vidsrc.sh/embed'), null)
  assert.equal(parseEmbedTarget('https://vidsrc.sh:8443/embed'), null)
  assert.equal(parseEmbedTarget('https://evil.test/?u=vidsrc.sh'), null)
})
