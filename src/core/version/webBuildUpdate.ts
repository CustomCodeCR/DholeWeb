/** Version manifest emitted by the Vite build and served at /version.json. */
export interface WebBuildVersion {
  version: string
  commit?: string | null
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function normalizeWebBuild(value: unknown): WebBuildVersion | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (typeof item.version !== 'string' || !SEMVER.test(item.version)) return null
  const commit = typeof item.commit === 'string' ? item.commit.trim() : ''
  return { version: item.version, commit: commit || null }
}

export function webBuildKey(build: WebBuildVersion): string {
  return `${build.version}:${build.commit || ''}`
}

export function requiresWebUpdate(current: WebBuildVersion, remote: unknown): boolean {
  const next = normalizeWebBuild(remote)
  if (!next) return false
  if (next.version !== current.version) return true
  // A rebuild can replace hashed chunks while SemVer stays the same.
  return Boolean(current.commit && next.commit && current.commit !== next.commit)
}


/** Cache-bust only this document; preserve the path, route query and hash. */
export const WEB_UPDATE_QUERY = '__dhole_update'
export const WEB_UPDATE_ATTEMPT = 'dhole.web.update-attempt.v1'

export function webUpdateUrl(href: string, attempt: string): string {
  const url = new URL(href)
  url.searchParams.set(WEB_UPDATE_QUERY, attempt)
  return url.toString()
}

export function verifyWebUpdate(target: WebBuildVersion, installed: WebBuildVersion): boolean {
  const expected = normalizeWebBuild(target)
  const actual = normalizeWebBuild(installed)
  if (!expected || !actual) return false
  if (expected.version === actual.version) return !expected.commit || expected.commit === actual.commit
  const a = actual.version.split('.').map(Number)
  const b = expected.version.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i]! > b[i]!
  }
  return false
}
