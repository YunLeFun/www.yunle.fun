<script setup lang="ts">
import type { CloudTrainBounds } from '~/utils/cloud-sea'
import { getCloudJourneyPath } from '~/utils/cloud-journey'

// 位于默认布局内，两个页面只更新边界；Canvas、相机时间和远处列车始终是同一份。
const route = useRoute()
const journeyPath = computed(() => getCloudJourneyPath(route.path))
const enabled = computed(() => journeyPath.value !== null)
const root = useTemplateRef('root')
const anchor = shallowRef<HTMLElement | null>(null)
const coachAnchor = shallowRef<HTMLElement | null>(null)
const train = shallowRef<CloudTrainBounds | null>(null)
const height = shallowRef<number>()
const visible = useElementVisibility(root)
const { traveling } = useCloudTravel()
const { active: entering, begin, finish } = useHomeEntrance()
const ready = shallowRef(false)
const canStartCanvas = shallowRef(false)
const nuxtApp = useNuxtApp()

onNuxtReady(() => {
  canStartCanvas.value = true
})

let measureFrame = 0

function measure() {
  measureFrame = 0
  const target = anchor.value
  const parent = root.value?.parentElement
  if (!target || !parent) {
    train.value = null
    return
  }
  const scene = parent.getBoundingClientRect()
  height.value = Math.ceil(target.getBoundingClientRect().bottom - scene.top + 32)
  const bounds = coachAnchor.value?.getBoundingClientRect()
  const coaches = Number(coachAnchor.value?.dataset.cloudCoaches)
  train.value = bounds && coaches > 0
    ? { left: bounds.left - scene.left, bottom: bounds.bottom - scene.top, pitch: bounds.width / (coaches + 1), coaches }
    : null
}

function scheduleMeasure() {
  if (typeof requestAnimationFrame === 'undefined') {
    measure()
    return
  }
  if (!measureFrame)
    measureFrame = requestAnimationFrame(measure)
}

async function locate() {
  await nextTick()
  anchor.value = enabled.value ? document.querySelector<HTMLElement>(`[data-cloud-journey="${journeyPath.value}"]`) : null
  coachAnchor.value = anchor.value?.querySelector<HTMLElement>('[data-cloud-coaches]') ?? null
  scheduleMeasure()
  if (ready.value && journeyPath.value === '/')
    begin()
  else if (journeyPath.value !== '/')
    finish()
}

function onReady() {
  ready.value = true
  if (journeyPath.value === '/')
    begin()
}

onMounted(locate)
watch(journeyPath, locate, { flush: 'post' })
useResizeObserver([anchor, coachAnchor], scheduleMeasure)
useEventListener('resize', scheduleMeasure, { passive: true })
const removePageHook = nuxtApp.hook('page:finish', locate)
onBeforeUnmount(() => {
  removePageHook()
  if (typeof cancelAnimationFrame !== 'undefined' && measureFrame)
    cancelAnimationFrame(measureFrame)
})
</script>

<template>
  <div
    v-show="enabled"
    ref="root"
    class="cloud-journey"
    :style="height ? { height: `${height}px` } : undefined"
    aria-hidden="true"
  >
    <LazyCloudsCloudSeaCanvas
      v-if="canStartCanvas"
      :train="train"
      :playing="enabled"
      :paused="!visible"
      :traveling="traveling"
      :entering="entering"
      @ready="onReady"
    />
  </div>
</template>

<style scoped>
.cloud-journey {
  position: absolute;
  z-index: 0;
  inset: 0 0 auto;
  height: clamp(42rem, 65vw, 52rem);
  overflow: clip;
  pointer-events: none;
  background:
    radial-gradient(ellipse 46% 20% at 4% 74%, var(--cloud-light), transparent),
    radial-gradient(ellipse 49% 18% at 84% 75%, var(--cloud-light), transparent),
    radial-gradient(ellipse 55% 20% at 40% 85%, var(--cloud-shade), transparent),
    linear-gradient(0deg, var(--cloud-light), transparent 46%),
    linear-gradient(180deg, var(--cloud-sky-top), var(--cloud-sky-horizon));
  mask-image: linear-gradient(#000 0 78%, transparent 100%);
}
</style>
