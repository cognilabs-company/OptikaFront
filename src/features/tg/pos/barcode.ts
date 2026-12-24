/** Reads barcodes from the camera picture: the phone's own detector where it has one (Android), our own copy elsewhere. */
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const

export type ReadCode = (video: HTMLVideoElement) => Promise<string | null>

interface NativeDetector {
  new (o: { formats: string[] }): { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
  getSupportedFormats: () => Promise<string[]>
}

let reader: Promise<ReadCode> | null = null

async function load(): Promise<ReadCode> {
  const native = (window as unknown as { BarcodeDetector?: NativeDetector }).BarcodeDetector
  const can = native ? await native.getSupportedFormats().catch(() => []) : []
  if (native && can.includes('ean_13')) {
    const d = new native({ formats: FORMATS.filter((f) => can.includes(f)) })
    return async (video) => (await d.detect(video))[0]?.rawValue ?? null
  }
  // iPhone: no detector in the browser. The WebAssembly file is served by us, not by a CDN
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) } })
  const d = new BarcodeDetector({ formats: [...FORMATS] })
  return async (video) => (await d.detect(video))[0]?.rawValue ?? null
}

/** Loaded once; a failed download (weak mobile internet) is tried again next time. */
export function barcodeReader(): Promise<ReadCode> {
  reader ??= load().catch((err: unknown) => {
    reader = null
    throw err
  })
  return reader
}
