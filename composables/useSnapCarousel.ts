/**
 * Mechanics shared by the home page carousels.
 *
 * The track is a native horizontal scroller: CSS scroll-snap does the
 * snapping and touch swipes stay native. This adds what CSS can't:
 * - the current position (index, visible range, progress, can prev/next)
 * - prev / next / goTo and arrow-key navigation
 * - mouse drag-to-scroll that never swallows a plain click
 * - whether the carousel is on screen / about to be (to load media lazily)
 *
 * Everything that reads the DOM runs after mount, so SSR and hydration see
 * the same initial state.
 */
import type { Ref } from 'vue'

export interface SnapCarouselOptions {
  /** the carousel region (visibility); defaults to the track */
  root?: Ref<HTMLElement | null>
  /** prev/next move one slide, or a page of fully visible slides */
  step?: 'slide' | 'page'
  /** which children of the track are slides (spacers are not); default: all */
  slideSelector?: string
}

export function useSnapCarousel(track: Ref<HTMLElement | null>, opts: SnapCarouselOptions = {}) {
  /** slide aligned with the snap edge */
  const index = ref(0)
  const count = ref(0)
  /** fully visible range (for "1–3 of 8") */
  const firstVisible = ref(0)
  const lastVisible = ref(0)
  const canPrev = ref(false)
  const canNext = ref(false)
  /** 0..1 horizontal scroll progress */
  const progress = ref(0)
  /** visible share of the whole strip (progress thumb width) */
  const visibleRatio = ref(0.35)
  const dragging = ref(false)
  const reducedMotion = ref(false)
  /** at least ~a third of the carousel is on screen */
  const inView = ref(false)
  /** on screen or about to be: time to load media (sticky) */
  const near = ref(false)

  const slides = () => {
    const el = track.value
    if (!el) return []
    const all = Array.from(el.children) as HTMLElement[]
    return opts.slideSelector ? all.filter(c => c.matches(opts.slideSelector!)) : all
  }
  /**
   * The snap edge: slides align after the track's scroll-padding-left. A
   * percentage-based padding may compute to a calc() string, so then use the
   * first slide's resting offset (it sits on the snap edge by design).
   */
  const padStart = (el: HTMLElement) => {
    const v = getComputedStyle(el).scrollPaddingLeft
    if (/^-?[\d.]+px$/.test(v)) return Number.parseFloat(v)
    const first = slides()[0]
    return first && first.offsetParent === el ? first.offsetLeft : 0
  }
  /**
   * Slide left edge relative to the track's visible content edge. Layout
   * offsets ignore transforms (slides may be scaled by scroll effects); the
   * rect is only a fallback when the track is not the offset parent.
   */
  const leftOf = (el: HTMLElement, s: HTMLElement) => s.offsetParent === el
    ? s.offsetLeft - el.scrollLeft
    : s.getBoundingClientRect().left - (el.getBoundingClientRect().left + el.clientLeft)

  function measure() {
    const el = track.value
    if (!el) return
    const list = slides()
    count.value = list.length
    const x = el.scrollLeft
    const max = el.scrollWidth - el.clientWidth
    canPrev.value = x > 2
    canNext.value = x < max - 2
    progress.value = max > 0 ? Math.min(1, Math.max(0, x / max)) : 0
    visibleRatio.value = el.scrollWidth > 0 ? Math.min(1, el.clientWidth / el.scrollWidth) : 1
    const pad = padStart(el)
    let best = 0
    let bestD = Number.POSITIVE_INFINITY
    let first = -1
    let last = -1
    list.forEach((s, i) => {
      const left = leftOf(el, s)
      const d = Math.abs(left - pad)
      if (d < bestD) {
        bestD = d
        best = i
      }
      // fully visible after the snap edge (anything before it is "behind")
      if (left >= pad - 2 && left + s.offsetWidth <= el.clientWidth + 2) {
        if (first < 0) first = i
        last = i
      }
    })
    // at the very end the last slides may not reach the snap edge: the last dot still lights up
    index.value = opts.step !== 'page' && !canNext.value && max > 2 ? list.length - 1 : best
    firstVisible.value = first < 0 ? best : first
    lastVisible.value = last < 0 ? best : last
  }

  function goTo(i: number, smooth = true) {
    const el = track.value
    const list = slides()
    if (!el || !list.length) return
    const k = Math.max(0, Math.min(list.length - 1, i))
    const max = el.scrollWidth - el.clientWidth
    const left = Math.max(0, Math.min(max, el.scrollLeft + leftOf(el, list[k]!) - padStart(el)))
    el.scrollTo({ left, behavior: smooth && !reducedMotion.value ? 'smooth' : 'auto' })
  }

  const stepSize = () => (opts.step === 'page' ? Math.max(1, lastVisible.value - firstVisible.value + 1) : 1)
  const next = () => goTo(index.value + stepSize())
  const prev = () => goTo(index.value - stepSize())

  // ---- keyboard ----
  function onKeydown(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const t = e.target as HTMLElement | null
    if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return
    if (e.key === 'ArrowRight') next()
    else if (e.key === 'ArrowLeft') prev()
    else if (e.key === 'Home') goTo(0)
    else if (e.key === 'End') goTo(count.value - 1)
    else return
    e.preventDefault()
  }

  // ---- mouse drag (touch and pens keep native scrolling) ----
  let suppressClick = false
  let suppressTimer: ReturnType<typeof setTimeout> | undefined
  let restoreTimer: ReturnType<typeof setTimeout> | undefined

  function restoreSnap() {
    const el = track.value
    clearTimeout(restoreTimer)
    if (!el || dragging.value) return
    el.style.scrollSnapType = ''
    el.style.scrollBehavior = ''
  }

  function onPointerdown(e: PointerEvent) {
    const el = track.value
    if (!el || e.pointerType !== 'mouse' || e.button !== 0) return
    if (el.scrollWidth <= el.clientWidth + 2) return
    const startX = e.clientX
    const startLeft = el.scrollLeft
    const startIndex = index.value
    let moved = false

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (!moved) {
        if (Math.abs(dx) < 6) return
        moved = true
        dragging.value = true
        clearTimeout(restoreTimer)
        el.style.scrollSnapType = 'none'
        el.style.scrollBehavior = 'auto'
        window.getSelection()?.removeAllRanges()
      }
      el.scrollLeft = startLeft - dx
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (!moved) return
      const dx = ev.clientX - startX
      measure()
      let target = index.value
      // a short flick still moves at least one slide
      if (target === startIndex && Math.abs(dx) > 40) target += dx < 0 ? 1 : -1
      dragging.value = false
      // glide to the target with snapping still off, then turn it back on
      goTo(target)
      el.addEventListener('scrollend', restoreSnap, { once: true })
      restoreTimer = setTimeout(restoreSnap, 700)
      // the click that ends a drag must not open the card under the cursor
      suppressClick = true
      clearTimeout(suppressTimer)
      suppressTimer = setTimeout(() => {
        suppressClick = false
      }, 120)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  /** bind with @click.capture on the track */
  function onClickCapture(e: MouseEvent) {
    if (!suppressClick) return
    suppressClick = false
    e.preventDefault()
    e.stopPropagation()
  }

  // ---- lifecycle ----
  let raf = 0
  const onScroll = () => {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      measure()
    })
  }
  let ro: ResizeObserver | null = null
  let mo: MutationObserver | null = null
  let ioView: IntersectionObserver | null = null
  let ioNear: IntersectionObserver | null = null

  onMounted(() => {
    const el = track.value
    if (!el) return
    reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.addEventListener('scroll', onScroll, { passive: true })
    ro = new ResizeObserver(onScroll)
    ro.observe(el)
    mo = new MutationObserver(onScroll)
    mo.observe(el, { childList: true })
    const root = opts.root?.value ?? el
    if ('IntersectionObserver' in window) {
      ioView = new IntersectionObserver((entries) => {
        for (const en of entries) inView.value = en.isIntersecting && en.intersectionRatio >= 0.3
      }, { threshold: [0, 0.3, 0.6] })
      ioView.observe(root)
      ioNear = new IntersectionObserver((entries) => {
        if (entries.some(en => en.isIntersecting)) {
          near.value = true
          ioNear?.disconnect()
        }
      }, { rootMargin: '400px 0px' })
      ioNear.observe(root)
    }
    else {
      inView.value = true
      near.value = true
    }
    measure()
  })

  onBeforeUnmount(() => {
    const el = track.value
    el?.removeEventListener('scroll', onScroll)
    el?.removeEventListener('scrollend', restoreSnap)
    ro?.disconnect()
    mo?.disconnect()
    ioView?.disconnect()
    ioNear?.disconnect()
    if (raf) cancelAnimationFrame(raf)
    clearTimeout(suppressTimer)
    clearTimeout(restoreTimer)
  })

  return {
    index,
    count,
    firstVisible,
    lastVisible,
    canPrev,
    canNext,
    progress,
    visibleRatio,
    dragging,
    reducedMotion,
    inView,
    near,
    goTo,
    next,
    prev,
    refresh: measure,
    onKeydown,
    onPointerdown,
    onClickCapture,
  }
}
