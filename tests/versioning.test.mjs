import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { parseVersion, bumpVersion } from '../scripts/semver.mjs'

test('MAJOR.MINOR.PATCH are valid, including zero', () => {
  assert.deepEqual(parseVersion('0.0.0'), { major: 0, minor: 0, patch: 0 })
  assert.deepEqual(parseVersion('12.34.56'), { major: 12, minor: 34, patch: 56 })
})

test('rejects invalid and ambiguous semantic versions', () => {
  for (const version of ['v1.2.3', '1.2', '1.2.3-beta', '1.2.3.4', '01.2.3', '1.-2.3', '1.2.a']) {
    assert.throws(() => parseVersion(version), /Invalid version/)
  }
})

test('increments only the selected level and resets lower components', () => {
  assert.equal(bumpVersion('1.2.3', 'patch'), '1.2.4')
  assert.equal(bumpVersion('1.2.3', 'minor'), '1.3.0')
  assert.equal(bumpVersion('1.2.3', 'major'), '2.0.0')
  assert.throws(() => bumpVersion('1.2.3', 'build'), /Bump type/)
})

test('production workflow keeps master push, dedicated runner and exact hosted artifacts', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy-production.yml', import.meta.url), 'utf8')
  assert.match(workflow, /on:\s*\n\s+push:\s*\n\s+branches: \[master\]/)
  assert.match(workflow, /\n\s+workflow_dispatch:/)
  const prepare = workflow.split('  prepare:\n')[1].split('  build:\n')[0]
  const build = workflow.split('  build:\n')[1].split('  deploy:\n')[0]
  const deploy = workflow.split('  deploy:\n')[1]
  assert.match(prepare, /runs-on: dhole-production/)
  assert.match(build, /runs-on: ubuntu-latest/)
  assert.match(build, /needs: prepare/)
  assert.match(deploy, /needs: build/)
  assert.match(deploy, /runs-on: dhole-production/)
  assert.match(deploy, /sha256sum -c SHA256SUMS/)
  assert.match(deploy, /Verify production bundle/)
  assert.match(deploy, /Acquire host deployment lease/)
  assert.doesNotMatch(workflow, /docker image prune/)
})

test('staging preparation and deployment use only the dedicated runner label', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy-staging.yml', import.meta.url), 'utf8')
  assert.equal((workflow.match(/^\s+runs-on: dhole-staging\s*$/gm) || []).length, 2)
  assert.equal((workflow.match(/Acquire host deployment lease \(shared\)/g) || []).length, 2)
  assert.match(workflow, /^\s+runs-on: ubuntu-latest\s*$/m)
  assert.doesNotMatch(workflow, /runs-on: \[self-hosted, linux, x64, dhole\]/)
})

test('production deploy never deletes other branches and prepares canonical environment', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy-production.yml', import.meta.url), 'utf8')
  assert.doesNotMatch(workflow, /git push origin --delete|Keep only master and develop branches/)
  assert.match(workflow, /prepare-environments\.sh/)
  assert.match(workflow, /Retry exact production image download/)
  assert.match(workflow, /Record 300 second deployment SLO/)
})
