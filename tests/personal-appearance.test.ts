import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appearanceContrast, hasAppearanceContrastIssue, parseAppearanceTheme } from '../src/core/utils/appearanceThemeFile.ts'

test('versioned exports round trip without private references', () => {
  const data = {
    formatVersion: 1,
    name: 'Emerald Dragon',
    theme: { mode: 'light', primaryColor: '#007759', textColors: { light: '#12382D', dark: '#A7F3D0' },
      glassEnabled: true, glassOpacity: 35, liquidBlur: 16 },
    background: { overlayOpacity: 0.4 },
    image: { type: 'image/jpeg', base64: '/9j/2Q==' },
  }
  assert.deepEqual(parseAppearanceTheme(JSON.stringify(data)), data)
  for (const invalid of [
    { ...data, formatVersion: 2 },
    { ...data, backgroundId: 'other-user' },
    { ...data, background: { url: '/api/auth/profile/me/images/background' } },
    { ...data, theme: { primaryColor: 'url(javascript:alert(1))' } },
    { ...data, theme: { mode: 'dark', textColors: { style: 'color: red' } } },
    { ...data, theme: { glassOpacity: 101, liquidBlur: 64 } },
    { ...data, image: { type: 'image/svg+xml', base64: 'PHM+' } },
  ]) assert.throws(() => parseAppearanceTheme(JSON.stringify(invalid)))
})

test('contrast uses WCAG relative luminance', () => {
  assert.equal(appearanceContrast('#ffffff', '#000000'), 21)
  assert.equal(appearanceContrast('#ffffff', '#ffffff'), 1)
  assert.ok(appearanceContrast('#12382d', '#ffffff') >= 4.5)
  assert.ok(appearanceContrast('#444444', '#333333') < 4.5)
  assert.equal(hasAppearanceContrastIssue({}, '#fc2800'), false)
  assert.equal(hasAppearanceContrastIssue({ primaryColor: '#007759', textColors: { light: '#12382d' } }, '#fc2800'), true)
})
