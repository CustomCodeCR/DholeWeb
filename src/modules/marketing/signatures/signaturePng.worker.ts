const pngHeader = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const encoder = new TextEncoder()

function chunk(name: string, data: Uint8Array) {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(encoder.encode(name), 4)
  bytes.set(data, 8)
  let crc = 0xffffffff
  for (const byte of bytes.subarray(4, -4)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  view.setUint32(bytes.length - 4, ~crc)
  return bytes
}

async function removeMetadata(png: Blob) {
  const buffer = await png.arrayBuffer()
  const view = new DataView(buffer)
  const decoder = new TextDecoder()
  const parts = [pngHeader]
  for (let offset = 8; offset < view.byteLength; ) {
    const size = view.getUint32(offset) + 12
    const name = decoder.decode(new Uint8Array(buffer, offset + 4, 4))
    if (/^[A-Z]|^(sRGB|iCCP|gAMA|cHRM|cICP|tRNS)$/.test(name)) {
      parts.push(new Uint8Array(buffer, offset, size))
    }
    offset += size
  }
  return new Blob(parts, { type: 'image/png' })
}

function colorBin(r: number, g: number, b: number) {
  if (r === 255 && g === 255 && b === 255) return 32768
  return ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
}

async function indexedPng({ data, width, height }: ImageData, maxBytes: number) {
  const counts = new Uint32Array(32769)
  const sums = new Float64Array(counts.length * 3)
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255) return null
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!
    const bin = colorBin(r, g, b)
    counts[bin]!++
    sums[bin * 3]! += r
    sums[bin * 3 + 1]! += g
    sums[bin * 3 + 2]! += b
  }
  const colors = Array.from(counts.keys()).filter((bin) => counts[bin] && bin !== 32768)
  function average(bin: number, channel: number) {
    return sums[bin * 3 + channel]! / counts[bin]!
  }
  function box(bins: number[]) {
    const count = bins.reduce((total, bin) => total + counts[bin]!, 0)
    const errors = [0, 1, 2].map((channel) => {
      const mean = bins.reduce((total, bin) => total + sums[bin * 3 + channel]!, 0) / count
      return bins.reduce(
        (error, bin) => error + counts[bin]! * (average(bin, channel) - mean) ** 2,
        0,
      )
    })
    const spread = Math.max(...errors)
    return { bins, channel: errors.indexOf(spread), spread, count }
  }

  // Weight palette splits by pixel frequency and reserve exact white for lettering.
  const boxes = [box(colors)]
  let smallerPalette: typeof boxes | undefined
  while (boxes.length < 255) {
    boxes.sort((a, b) => b.spread - a.spread)
    if (boxes.length === 191) smallerPalette = boxes.slice()
    const largest = boxes[0]!
    if (largest.bins.length < 2 || !(largest.spread > 0)) break
    largest.bins.sort((a, b) => average(a, largest.channel) - average(b, largest.channel))
    let middle = 0
    let left = 0
    do {
      left += counts[largest.bins[middle++]!]!
    } while (left < largest.count / 2 && middle < largest.bins.length - 1)
    boxes.splice(0, 1, box(largest.bins.slice(0, middle)), box(largest.bins.slice(middle)))
  }

  async function encode(paletteBoxes: typeof boxes) {
    const palette = [255, 255, 255]
    const indices = new Uint8Array(counts.length)
    for (const { bins, count } of paletteBoxes) {
      if (!bins.length) continue
      const index = palette.length / 3
      for (let channel = 0; channel < 3; channel++) {
        palette.push(
          Math.round(bins.reduce((total, bin) => total + sums[bin * 3 + channel]!, 0) / count),
        )
      }
      for (const bin of bins) indices[bin] = index
    }

    const scanlines = new Uint8Array((width + 1) * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        scanlines[y * (width + 1) + x + 1] =
          indices[colorBin(data[i]!, data[i + 1]!, data[i + 2]!)]!
      }
    }
    const compressed = await new Response(
      new Blob([scanlines]).stream().pipeThrough(new CompressionStream('deflate')),
    ).arrayBuffer()
    const header = new Uint8Array(13)
    const view = new DataView(header.buffer)
    view.setUint32(0, width)
    view.setUint32(4, height)
    header.set([8, 3], 8)
    return new Blob(
      [
        pngHeader,
        chunk('IHDR', header),
        chunk('sRGB', new Uint8Array([0])),
        chunk('PLTE', new Uint8Array(palette)),
        chunk('IDAT', new Uint8Array(compressed)),
        chunk('IEND', new Uint8Array()),
      ],
      { type: 'image/png' },
    )
  }

  const png = await encode(boxes)
  if (png.size <= maxBytes) return png
  const smaller = smallerPalette && (await encode(smallerPalette))
  return smaller && smaller.size <= maxBytes ? smaller : null
}

self.onmessage = async ({ data }: MessageEvent<{ bitmap: ImageBitmap; maxBytes: number }>) => {
  const { bitmap, maxBytes } = data
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    const lossless = await removeMetadata(await canvas.convertToBlob({ type: 'image/png' }))
    if (lossless.size <= maxBytes) {
      self.postMessage(lossless)
      return
    }
    const indexed = await indexedPng(ctx.getImageData(0, 0, canvas.width, canvas.height), maxBytes)
    self.postMessage(indexed)
  } catch {
    self.postMessage(false)
  } finally {
    bitmap.close()
  }
}
