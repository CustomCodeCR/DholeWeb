import { artwork } from './signatureArtwork'
import { background, phoneIcon, emailIcon } from './signatureImages'

export const signatureTemplateVersion = '1.0.3'
export const signatureWidth = 2048
export const signatureHeight = 689
export const signatureResolutions = [2048, 1024, 800] as const
export type SignatureResolution = typeof signatureResolutions[number]
export interface SignatureData {
  name: string
  surname: string
  job: string
  email: string
  phone: string
  ext: string
  alt: string
}
type Face = keyof typeof artwork
type Alignment = 'left' | 'center' | 'right'
type GlyphRun = { items: Array<[number, string]>; left: number; right: number; units: number }

export function glyphRun(text: string, face: Face): GlyphRun {
  const f = artwork[face]
  let cursor = 0, left = Infinity, right = -Infinity
  const items: GlyphRun['items'] = []
  for (const c of text.normalize('NFC')) {
    const g = f.glyphs[c] ?? f.glyphs['?']
    if (!g) continue
    if (g[2]) {
      left = Math.min(left, cursor + g[2][0])
      right = Math.max(right, cursor + g[2][2])
      items.push([cursor, g[1]])
    }
    cursor += g[0]
  }
  return { items, left: Number.isFinite(left) ? left : 0, right: Number.isFinite(right) ? right : 0, units: f.units }
}
export function fitted(run: GlyphRun, max: number, size: number) {
  const width = (run.right - run.left) / run.units
  return width > 0 ? Math.min(size, max / width) : size
}
export function signatureContactGroups(data: SignatureData) {
  const phone = data.phone.trim(), ext = data.ext.trim(), alt = data.alt.trim(), email = data.email.trim()
  const phones = [phone ? phone + (ext ? ' Ext. ' + ext : '') : '', alt].filter(Boolean)
  const groups: Array<{kind: 'phone' | 'email'; lines: string[]; height: number}> = []
  if (phones.length) groups.push({kind: 'phone', lines: phones, height: phones.length === 2 ? 84 : 55})
  if (email) groups.push({kind: 'email', lines: [email], height: 37})
  const gap = 36, total = groups.reduce((n, g) => n + g.height, 0) + Math.max(0, groups.length - 1) * gap
  let top = 526 - total / 2
  return groups.map(g => {
    const center = top + g.height / 2
    top += g.height + gap
    return { ...g, center }
  })
}
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Signature artwork unavailable'))
    image.src = src
  })
}
export async function createSignatureRenderer(canvas: HTMLCanvasElement) {
  const [bg, phone, email] = await Promise.all([background, phoneIcon, emailIcon].map(loadImage))
  if (!bg || !phone || !email) throw new Error('Signature artwork unavailable')
  canvas.width = signatureWidth
  canvas.height = signatureHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const paths = new Map<string, Path2D>()
  function drawRun(run: GlyphRun, x: number, y: number, size: number, align: Alignment = 'left', outline = false) {
    const scale = size / run.units
    const offset = align === 'right' ? run.right : align === 'center' ? (run.left + run.right) / 2 : run.left
    ctx!.save()
    ctx!.translate(x - offset * scale, y)
    ctx!.scale(scale, -scale)
    ctx!.fillStyle = '#fff'
    ctx!.strokeStyle = '#fff'
    ctx!.lineJoin = 'round'
    ctx!.lineWidth = 3.5 / scale
    for (const [pos, d] of run.items) {
      let path = paths.get(d)
      if (!path) { path = new Path2D(d); paths.set(d, path) }
      ctx!.save()
      ctx!.translate(pos, 0)
      if (outline) ctx!.stroke(path); else ctx!.fill(path)
      ctx!.restore()
    }
    ctx!.restore()
  }
  function txt(text: string, x: number, y: number, max: number, size: number, align: Alignment = 'left') {
    const run = glyphRun(text, 'details')
    drawRun(run, x, y, fitted(run, max, size), align)
  }
  function render(data: SignatureData) {
    ctx!.clearRect(0, 0, signatureWidth, signatureHeight)
    ctx!.drawImage(bg!, 0, 0)
    const a = glyphRun(data.name.trim(), 'name'), b = glyphRun(data.surname.trim(), 'name')
    drawRun(a, 1283, 225, fitted(a, 600, 108), 'right')
    drawRun(b, 1155, 337, fitted(b, 535, 108), 'left', true)
    if (data.job.trim()) txt(data.job.trim().toLocaleUpperCase('es'), 890, 310, 432, 25, 'center')
    for (const g of signatureContactGroups(data)) {
      if (g.kind === 'phone') {
        ctx!.drawImage(phone!, 680, g.center - phone!.naturalHeight / 2)
        g.lines.forEach((v, i) => txt(v, 750, g.center + 13 + (i - (g.lines.length - 1) / 2) * 42, 655, 30))
      } else {
        ctx!.drawImage(email!, 677, g.center - email!.naturalHeight / 2)
        txt(g.lines[0]!, 760, g.center + 11, 530, 32)
      }
    }
  }
  function png(data: SignatureData, width: SignatureResolution): Promise<Blob> {
    if (!data.name.trim() || !signatureResolutions.includes(width)) return Promise.reject(new Error('Invalid signature data'))
    render(data)
    const output = document.createElement('canvas')
    output.width = width
    output.height = Math.round(width * signatureHeight / signatureWidth)
    const c = output.getContext('2d')
    if (!c) return Promise.reject(new Error('Canvas unavailable'))
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    c.drawImage(canvas, 0, 0, output.width, output.height)
    return new Promise((resolve, reject) => output.toBlob(b => b ? resolve(b) : reject(new Error('PNG unavailable')), 'image/png'))
  }
  return { render, png }
}
export function signatureFilename(data: SignatureData) {
  const slug = [data.name, data.surname].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return 'firma-' + (slug || 'colaborador') + '.png'
}
