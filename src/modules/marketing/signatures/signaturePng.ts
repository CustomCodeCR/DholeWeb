export const signaturePngMaxBytes = 250_000

export async function optimizeSignaturePng(
  canvas: HTMLCanvasElement,
  targetWidth: number,
  resolutionSteps: readonly number[],
  draw: (width: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./signaturePng.worker.ts', import.meta.url), {
    type: 'module',
  })
  try {
    for (let width = targetWidth; ; ) {
      signal?.throwIfAborted()
      draw(width)
      const bitmap = await createImageBitmap(canvas)
      const png = await new Promise<Blob | null>((resolve, reject) => {
        if (signal?.aborted) {
          bitmap.close()
          reject(signal.reason)
          return
        }
        const stop = () => reject(signal?.reason)
        signal?.addEventListener('abort', stop, { once: true })
        worker.onmessage = ({ data }) => {
          signal?.removeEventListener('abort', stop)
          if (data instanceof Blob || data === null) resolve(data)
          else reject(new Error('PNG encoding failed'))
        }
        worker.onerror = worker.onmessageerror = () => {
          signal?.removeEventListener('abort', stop)
          reject(new Error('PNG worker failed'))
        }
        worker.postMessage({ bitmap, maxBytes: signaturePngMaxBytes }, [bitmap])
      })
      if (png?.type === 'image/png' && png.size > 0 && png.size <= signaturePngMaxBytes) return png
      if (width <= 1) throw new Error('PNG size limit unavailable')
      width = Math.max(Math.floor(width * 0.85), ...resolutionSteps.filter((step) => step < width))
    }
  } finally {
    worker.terminate()
  }
}
