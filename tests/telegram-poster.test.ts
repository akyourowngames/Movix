import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import sharp from 'sharp'
import { preparePoster, PosterUnavailableError, POSTER_MAX_BYTES, POSTER_MAX_WIDTH } from '../src/lib/telegram/poster.ts'

test('poster: resizes wide sources to 1080px JPEG under 10MB', async () => {
  const source = await sharp({
    create: { width: 1600, height: 2400, channels: 3, background: '#1b2a3a' },
  }).png().toBuffer()

  const server = createServer((req, res) => {
    if (req.url === '/poster.png') {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end(source)
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('missing')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const base = `http://127.0.0.1:${port}`

  try {
    const poster = await preparePoster(`${base}/poster.png`)
    assert.equal(poster.width, POSTER_MAX_WIDTH)
    assert.equal(poster.height, 1620)
    assert.equal(poster.filename, 'poster.jpg')
    assert.equal(poster.buffer[0], 0xff)
    assert.equal(poster.buffer[1], 0xd8)
    assert.equal(poster.bytes <= POSTER_MAX_BYTES, true)
    const meta = await sharp(poster.buffer).metadata()
    assert.equal(meta.format, 'jpeg')
    assert.equal(meta.width, 1080)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

test('poster: does not upscale small posters', async () => {
  const source = await sharp({
    create: { width: 500, height: 750, channels: 3, background: '#223344' },
  }).jpeg().toBuffer()

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'image/jpeg' })
    res.end(source)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  try {
    const poster = await preparePoster(`http://127.0.0.1:${port}/small.jpg`)
    assert.equal(poster.width, 500)
    assert.equal(poster.height, 750)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

test('poster: 404 and missing URLs reject with PosterUnavailableError', async () => {
  const server = createServer((_req, res) => {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('nope')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  try {
    await assert.rejects(
      () => preparePoster(`http://127.0.0.1:${port}/gone.jpg`),
      (error: unknown) => error instanceof PosterUnavailableError
    )
    await assert.rejects(
      () => preparePoster(null),
      (error: unknown) => error instanceof PosterUnavailableError
    )
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
