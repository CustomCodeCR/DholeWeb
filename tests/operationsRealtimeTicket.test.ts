import test from 'node:test'
import assert from 'node:assert/strict'
import { requestOperationsSocketUrl } from '../src/modules/operations/utils/operationsRealtimeTicket.ts'

test('12 KB JWT travels in authorization, never in the WebSocket URL', async () => {
  const token = 'x'.repeat(12161)
  const ticket = 'A'.repeat(64)
  const request: typeof fetch = async (input, init) => {
    assert.equal(String(input), 'https://example.test/api/operations/realtime/ticket')
    assert.equal(init?.method, 'POST')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init?.redirect, 'error')
    return Response.json({ ticket })
  }
  const url = await requestOperationsSocketUrl('https://example.test', token, request)
  assert.equal(url, 'wss://example.test/hubs/operations?ticket=' + ticket)
  assert.ok(url.length < 200)
  assert.ok(!url.includes(token))
  assert.ok(!url.includes('access_token'))
})

test('each reconnect requests a fresh ticket and rejects unsafe ticket responses', async () => {
  let calls = 0
  const request: typeof fetch = async () => Response.json({ ticket: (++calls === 1 ? 'A' : 'B').repeat(64) })
  const a = await requestOperationsSocketUrl('https://example.test', 'jwt', request)
  const b = await requestOperationsSocketUrl('https://example.test', 'jwt', request)
  assert.notEqual(a, b)
  await assert.rejects(requestOperationsSocketUrl('https://example.test', 'jwt', async () => Response.json({ ticket: 'x'.repeat(12000) })), /Invalid/)
  await assert.rejects(requestOperationsSocketUrl('https://example.test', 'jwt', async () => new Response(null, { status: 401 })), /401/)
})
