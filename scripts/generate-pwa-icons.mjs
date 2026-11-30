/**
 * Renders PWA icons from src/app/icon.svg using a headless Chrome/Edge.
 * Usage: node scripts/generate-pwa-icons.mjs
 * Set CHROME_PATH to override the browser binary.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const root = process.cwd()
const svg = readFileSync(path.join(root, 'src/app/icon.svg'), 'utf8')
const iconDir = path.join(root, 'public/icons')
mkdirSync(iconDir, { recursive: true })

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)

const chrome = candidates.find((candidate) => existsSync(candidate))
if (!chrome) {
  throw new Error('Chrome or Edge not found. Set CHROME_PATH and retry.')
}

const work = path.join(tmpdir(), `cinehindi-icons-${Date.now()}`)
mkdirSync(work, { recursive: true })

const page = (size, { inset = 0, background = 'transparent' } = {}) => {
  const inner = Math.round(size - inset * 2)
  return `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:${size}px;height:${size}px;background:${background};overflow:hidden}
body{display:flex;align-items:center;justify-content:center}
svg{display:block;width:${inner}px;height:${inner}px}
</style>${svg}`
}

const render = (file, size, options) => {
  const htmlPath = path.join(work, `${path.basename(file)}.html`)
  writeFileSync(htmlPath, page(size, options))
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--force-device-scale-factor=1',
      `--window-size=${size},${size}`,
      '--default-background-color=00000000',
      `--user-data-dir=${path.join(work, 'profile')}`,
      `--screenshot=${file}`,
      `file:///${htmlPath.replace(/\\/g, '/')}`,
    ],
    { stdio: 'ignore' }
  )
}

try {
  render(path.join(iconDir, 'icon-192.png'), 192)
  render(path.join(iconDir, 'icon-512.png'), 512)
  render(path.join(iconDir, 'maskable-512.png'), 512, {
    inset: 51,
    background: '#0b0d0f',
  })
  render(path.join(root, 'src/app/apple-icon.png'), 180, {
    inset: 8,
    background: '#0b0d0f',
  })
  console.log('Generated PWA icons in public/icons and src/app/apple-icon.png')
} finally {
  rmSync(work, { recursive: true, force: true })
}
