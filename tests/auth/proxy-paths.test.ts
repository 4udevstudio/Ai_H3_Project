import assert from 'node:assert/strict'
import { test } from 'node:test'

import { classifyProxyPath } from '../../lib/backend-proxy'

const allowed: Array<[string, string]> = [
  ['GET', '/api/system/health'],
  ['GET', '/api/generations'],
  ['POST', '/api/generations'],
  ['POST', '/api/generations/job-1/cancel'],
  ['DELETE', '/api/generations/job-1'],
  ['POST', '/api/generations/clear-finished'],
  ['POST', '/api/uploads/reference'],
  ['POST', '/api/uploads/references'],
  ['GET', '/api/system/frames/file'],
  ['GET', '/api/system/storage-stats'],
  ['POST', '/api/system/prompt-enhance'],
  ['GET', '/api/system/connection'],
  ['GET', '/api/system/paths'],
  ['GET', '/api/system/comfyui-check'],
  ['GET', '/api/llm/status'],
  ['GET', '/api/workflows/ref2va/template'],
  ['POST', '/api/workflows/ref2va/build'],
  ['GET', '/api/media/videos/clip.mp4'],
  ['GET', '/api/media/thumbnails/clip.jpg'],
  ['GET', '/api/media/frames/last.jpg'],
  ['GET', '/api/media/films/final.mp4'],
  ['GET', '/api/media/audio/bed.wav'],
  ['POST', '/api/media/extract-frame'],
  ['POST', '/api/media/delete'],
  ['DELETE', '/api/media/file'],
  ['POST', '/api/media/concat'],
  ['POST', '/api/media/frames/list'],
  ['POST', '/api/media/frames/delete-batch'],
  ['POST', '/api/media/frames/send-to-comfyui'],
  ['GET', '/health'],
  ['GET', '/'],
  ['POST', '/jobs/generate-scene'],
  ['GET', '/jobs/job-1'],
]

for (const [method, path] of allowed) {
  test(`proxy allows ${method} ${path}`, () => {
    assert.equal(classifyProxyPath(method, path), 'allow')
  })
}

test('proxy marks POST /api/system/connection admin-only', () => {
  assert.equal(classifyProxyPath('POST', '/api/system/connection'), 'admin')
})

test('proxy marks POST /api/system/connection/test admin-only', () => {
  assert.equal(classifyProxyPath('POST', '/api/system/connection/test'), 'admin')
})

for (const path of ['/docs', '/redoc', '/openapi.json', '/docs/oauth']) {
  test(`proxy denies ${path}`, () => {
    assert.equal(classifyProxyPath('GET', path), 'deny')
  })
}

for (const path of ['/api/../docs', '/api/%2e%2e/secret', '/api/%2fetc', '/api/media/..\\..\\secret']) {
  test(`proxy denies traversal ${path}`, () => {
    assert.equal(classifyProxyPath('GET', path), 'deny')
  })
}
