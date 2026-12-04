import test from 'node:test'
import assert from 'node:assert/strict'
import { createRefreshCoordinator, isTerminalRefreshFailure, type RefreshSessionIdentity } from '../src/core/auth/sessionRefreshCoordinator.ts'

const oldSession = { sessionId: 's1', accessToken: 'old', refreshToken: 'r1' }
test('concurrent refreshes coalesce; stale callers reuse rotated token', async () => {
  let stored: RefreshSessionIdentity = { ...oldSession }
  let calls = 0
  const renew = createRefreshCoordinator(() => stored, token => token === 'new', async () => {
    calls++
    stored = { sessionId: 's1', accessToken: 'new', refreshToken: 'r2' }
    return true
  })
  assert.deepEqual(await Promise.all([renew('s1','old'), renew('s1','old'), renew('s1','old')]), [true,true,true])
  assert.equal(await renew('s1','old'), true)
  assert.equal(calls, 1)
})
test('temporary failures do not poison subsequent refresh attempts', async () => {
  let calls = 0
  const renew = createRefreshCoordinator(() => oldSession, () => false, async () => {
    if (++calls === 1) throw new Error('offline')
    return true
  })
  await assert.rejects(renew('s1','old'), /offline/)
  assert.equal(await renew('s1','old'), true)
  assert.equal(calls, 2)
})
test('a request from a previous login cannot refresh the current login', async () => {
  let calls = 0
  const renew = createRefreshCoordinator(() => ({...oldSession, sessionId:'s2'}), () => true, async () => { calls++; return true })
  assert.equal(await renew('s1','old'), false)
  assert.equal(calls, 0)
})
test('exclusive lock rechecks storage after another tab rotates credentials', async () => {
  let stored: RefreshSessionIdentity = {...oldSession}
  let calls = 0
  const renew = createRefreshCoordinator(() => stored, token => token === 'new', async () => { calls++; return true }, async task => {
    stored = {sessionId:'s1',accessToken:'new',refreshToken:'r2'}
    return task()
  })
  assert.equal(await renew('s1','old'), true)
  assert.equal(calls, 0)
})

test('only known Auth domain failures and authentication rejection clear credentials', () => {
  for (const code of ['InvalidRefreshToken','SessionRevoked','RefreshTokenExpired','UserNotFound','UserInactive','UserLocked']) {
    assert.equal(isTerminalRefreshFailure(400, {code: 'Auth.' + code}), true)
  }
  assert.equal(isTerminalRefreshFailure(400, {error: {code: 'Auth.SessionRevoked'}}), true)
  for (const status of [429, 500, 502, 503, 504]) {
    assert.equal(isTerminalRefreshFailure(status, {code: 'Auth.InvalidRefreshToken'}), false)
  }
  assert.equal(isTerminalRefreshFailure(400, {code:'Gateway.BadRequest'}), false)
  assert.equal(isTerminalRefreshFailure(400, null), false)
  assert.equal(isTerminalRefreshFailure(401, null), true)
  assert.equal(isTerminalRefreshFailure(403, null), true)
})
