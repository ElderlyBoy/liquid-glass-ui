// ── 快照资源加载 ─────────────────────────────────────────────
// 图片与内联 SVG 都是异步解码的，而快照必须是同步绘制。
// 因此这里维护一个小缓存：未就绪时先跳过，加载完成后通知 Renderer 重新快照。
// 跨域图片会先做 1x1 可读性探测，不可读就跳过，避免整张纹理被污染。

type AssetListener = () => void

const listeners = new Set<AssetListener>()

export interface LoadedImage {
  image: HTMLImageElement
  state: 'loading' | 'ready' | 'failed'
}

const images = new Map<string, LoadedImage>()
const readable = new WeakMap<HTMLImageElement, boolean>()
const armed = new WeakSet<HTMLImageElement>()

interface SvgEntry {
  source: string
  image: HTMLImageElement
  ready: boolean
}

const svgEntries = new WeakMap<SVGSVGElement, SvgEntry>()

export function onAssetsReady(listener: AssetListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(): void {
  for (const listener of listeners) listener()
}

function absoluteUrl(url: string): string {
  try {
    return new URL(url, document.baseURI).href
  } catch {
    return url
  }
}

/** 通过 1x1 画布验证图片是否可读；跨域且未授权 CORS 的图片会抛 SecurityError */
function canRead(image: HTMLImageElement): boolean {
  const cached = readable.get(image)
  if (cached !== undefined) return cached
  let result = false
  try {
    const probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    const ctx = probe.getContext('2d')
    if (ctx) {
      ctx.drawImage(image, 0, 0, 1, 1)
      ctx.getImageData(0, 0, 1, 1)
      result = true
    }
  } catch {
    result = false
  }
  readable.set(image, result)
  return result
}

function armElement(image: HTMLImageElement): void {
  if (armed.has(image)) return
  armed.add(image)
  const done = () => notify()
  image.addEventListener('load', done, { once: true })
  image.addEventListener('error', done, { once: true })
}

/** 取 URL 对应的已解码图片；未就绪返回 null，并在加载完成后触发重新快照 */
export function imageForUrl(url: string): HTMLImageElement | null {
  const source = absoluteUrl(url)
  const cached = images.get(source)
  if (cached) return cached.state === 'ready' && canRead(cached.image) ? cached.image : null

  const image = new Image()
  const entry: LoadedImage = { image, state: 'loading' }
  images.set(source, entry)

  if (/^https?:/.test(source) && new URL(source).origin !== window.location.origin) {
    image.crossOrigin = 'anonymous'
  }

  image.addEventListener(
    'load',
    () => {
      entry.state = canRead(image) ? 'ready' : 'failed'
      notify()
    },
    { once: true },
  )
  image.addEventListener(
    'error',
    () => {
      entry.state = 'failed'
      notify()
    },
    { once: true },
  )
  image.src = source
  return null
}

/** <img> 元素本身由浏览器加载；等它 complete 后再画，避免空白 */
export function elementImage(image: HTMLImageElement): HTMLImageElement | null {
  if (!image.complete || image.naturalWidth <= 0) {
    armElement(image)
    return null
  }
  return canRead(image) ? image : null
}

/** 内联 SVG 序列化为 data URL 图片；首次调用返回 null，加载完成后通知重绘 */
export function svgImageFor(element: SVGSVGElement): HTMLImageElement | null {
  const clone = element.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const source = new XMLSerializer().serializeToString(clone)

  let entry = svgEntries.get(element)
  if (entry && entry.source === source) {
    return entry.ready ? entry.image : null
  }

  const image = new Image()
  const created: SvgEntry = { source, image, ready: false }
  svgEntries.set(element, created)
  image.addEventListener(
    'load',
    () => {
      created.ready = true
      notify()
    },
    { once: true },
  )
  image.addEventListener('error', () => notify(), { once: true })
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  return null
}
