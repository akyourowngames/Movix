import { NextResponse } from 'next/server'

export const runtime = 'edge'

const HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><script>
try {
  parent.postMessage({ type: 'movix-frame-probe', innerWidth: window.innerWidth, innerHeight: window.innerHeight }, '*')
} catch (e) {}
</script></body></html>`

export async function GET() {
  return new NextResponse(HTML, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}
