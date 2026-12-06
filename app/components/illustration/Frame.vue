<script setup lang="ts">
import { useSkyParallax } from '~/composables/useSkyParallax'

/**
 * 交互插画的画框：晴空 / 黄昏背景 + 随时辰的天色层 + 鼠标视差变量（--px / --py）+ 容器查询单位。
 *
 * 场景内部用 cqw / cqh 排版，画框是什么比例都能自适应；离开视口时暂停所有循环动画，
 * 系统要求减少动态效果时只保留静态画面。
 * 场景里的每朵 YlfCuteCloud 都可以戳：点在云的实色部分上会 Q 弹一下，并记进云朵收藏。
 */
const props = withDefaults(defineProps<{
  /** 天色：day 晴空、dawn 清晨暖光 */
  tone?: 'day' | 'dawn'
}>(), {
  tone: 'day',
})

const root = shallowRef<HTMLElement | null>(null)
useSkyParallax(root)

const visible = shallowRef(true)
useIntersectionObserver(root, ([entry]) => {
  visible.value = entry?.isIntersecting ?? true
})

const { collect } = useCloudCollection()
function poke(event: MouseEvent) {
  const cloud = (event.target as Element | null)?.closest('.ylf-cute-cloud')
  if (cloud)
    collect(cloud)
}

defineExpose({ root })
</script>

<template>
  <div
    ref="root"
    class="ylf-illustration ylf-sky-phase"
    :data-tone="props.tone"
    :data-paused="visible ? undefined : ''"
    aria-hidden="true"
    @click="poke"
  >
    <span class="ylf-illustration__sun" />
    <slot :visible="visible" />
  </div>
</template>

<style scoped>
.ylf-illustration {
  /* 底色已直接派生自四相 --cloud-*，关闭 .ylf-sky-phase 的重复叠色滤镜，只保留夜空星点 */
  --ylf-sky-tint: none;
  --sky-top: var(--cloud-sky-top);
  --sky-mid: color-mix(in srgb, var(--cloud-sky-top) 35%, var(--cloud-sky-horizon));
  --sky-low: var(--cloud-light);
  --sun: color-mix(in srgb, var(--cloud-light) 86%, #fff5cc);

  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 100%;
  height: 100%;
  min-height: 10rem;
  background-image:
    var(--ylf-paper-grain), linear-gradient(170deg, var(--sky-top) 0%, var(--sky-mid) 55%, var(--sky-low) 100%);
  background-repeat: repeat, no-repeat;
  background-size:
    64px 64px,
    100% 100%;
  perspective: 900px;
  container-type: size;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.ylf-illustration::after {
  position: absolute;
  z-index: 2;
  inset: auto 0 0;
  height: 6px;
  background: linear-gradient(
    to bottom,
    transparent,
    color-mix(in srgb, var(--ylf-paper-crease) 78%, transparent) 85%,
    color-mix(in srgb, var(--ylf-paper-rim) 40%, transparent)
  );
  pointer-events: none;
  content: '';
}

.ylf-illustration[data-tone='dawn'] {
  --sky-mid: color-mix(in srgb, var(--cloud-sky-horizon) 78%, #ffd8c2);
  --sky-low: color-mix(in srgb, var(--cloud-light) 72%, #ffe9cf);
}

.dark .ylf-illustration,
.dark .ylf-illustration[data-tone='dawn'] {
  --sun: color-mix(in srgb, var(--cloud-light) 70%, #ffd6aa);
}

.ylf-illustration__sun {
  position: absolute;
  z-index: 0;
  top: -18cqh;
  right: -8cqw;
  width: 60cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, var(--sun), transparent 62%);
  pointer-events: none;
}

/* 云只在画出来的实色部分接收点击（svg 外框的透明处仍然穿透）；烟囱冒出的小云太快，不算 */
.ylf-illustration :deep(.ylf-cute-cloud:not(.studio__puff) > *) {
  cursor: pointer;
  pointer-events: visiblePainted;
}

/* 离开视口或减少动态效果时，场景里的循环动画全部停下 */
.ylf-illustration[data-paused] :deep(*) {
  animation-play-state: paused !important;
}

@media (prefers-reduced-motion: reduce) {
  .ylf-illustration :deep(*) {
    animation: none !important;
  }
}
</style>
