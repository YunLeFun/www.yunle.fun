<script setup lang="ts">
defineProps<{ phase: 'review' | 'sending' | 'pending' | 'credited' }>()
const id = useId()
</script>

<template>
  <svg class="transfer" :data-phase="phase" viewBox="0 0 240 76" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="`${id}-gold`" x2=".4" y2="1">
        <stop stop-color="#fff4ac" />
        <stop offset=".52" stop-color="#ffd157" />
        <stop offset="1" stop-color="#ffac24" />
      </linearGradient>
      <linearGradient :id="`${id}-blue`" x2=".65" y2="1">
        <stop stop-color="#63e9ff" />
        <stop offset=".6" stop-color="#289aff" />
        <stop offset="1" stop-color="#3261e7" />
      </linearGradient>
      <path :id="`${id}-star`" d="M0-14Q2-2 13 0Q2 2 0 14Q-2 2-13 0Q-2-2 0-14" />
    </defs>
    <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2">
      <path opacity=".32" stroke-dasharray="1 6" d="M68 42H172" />
      <path opacity=".65" d="M116 37l5 5-5 5m7-10 5 5-5 5" />
    </g>
    <g transform="translate(44 42)">
      <circle r="27" fill="#ffc546" opacity=".15" />
      <g class="token">
        <circle cy="2" r="20" fill="#d88811" />
        <circle r="20" :fill="`url(#${id}-gold)`" />
        <circle r="16" stroke="#fffa" stroke-width="1.5" fill="none" />
        <path d="M-6 6a5 5 0 0 1-1-10 7 7 0 0 1 14 1 4.5 4.5 0 0 1 0 9Z" fill="#a75c03" />
      </g>
    </g>
    <g transform="translate(196 42)">
      <circle r="27" fill="currentColor" opacity=".1" />
      <circle v-if="phase === 'credited'" class="halo" r="20" fill="none" stroke="currentColor" />
      <g class="point">
        <circle cy="2" r="20" fill="#2155c4" />
        <circle r="20" :fill="`url(#${id}-blue)`" />
        <use :href="`#${id}-star`" fill="white" />
        <use :href="`#${id}-star`" fill="white" transform="translate(9 -9) scale(.32)" />
      </g>
      <g v-if="phase === 'credited'" fill="currentColor">
        <g v-for="n in 8" :key="n" :transform="`rotate(${n * 45})`">
          <circle class="ray" r="2" :fill="n % 2 ? '#ffb220' : 'currentColor'" />
        </g>
      </g>
    </g>
    <g v-if="phase === 'sending' || phase === 'credited'" transform="translate(44 42)">
      <g v-for="n in 3" :key="n" class="flight" :style="{ '--delay': `${(n - 1) * 140}ms` }">
        <circle class="flip" r="6" :fill="`url(#${id}-gold)`" stroke="#d88811" />
        <use class="spark" :href="`#${id}-star`" fill="currentColor" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.transfer {
  display: block;
  width: min(100%, 15rem);
  margin-inline: auto;
  color: var(--ylf-c-brand);
}
.halo,
.flight,
.ray {
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  [data-phase='review'] .token,
  [data-phase='review'] .point {
    animation: settle 480ms var(--ylf-ease-standard) backwards;
  }
  [data-phase='review'] .point {
    animation-delay: 100ms;
  }
  .flight {
    animation: travel 1100ms linear var(--delay) both;
  }
  .flip {
    animation: flip 1100ms var(--delay) both;
  }
  .spark {
    animation: light 1100ms var(--delay) both;
  }
  [data-phase='sending'] :is(.flight, .flip, .spark) {
    animation-iteration-count: infinite;
  }
  [data-phase='credited'] .point {
    animation: settle 480ms 720ms var(--ylf-ease-standard);
  }
  .halo,
  .ray {
    animation: ripple 560ms 800ms ease-out;
  }
  .ray {
    animation-name: burst;
  }
}
@keyframes settle {
  0% {
    transform: scale(0.78) rotate(-12deg);
  }
  62% {
    transform: scale(1.12) rotate(4deg);
  }
  100% {
    transform: none;
  }
}
@keyframes travel {
  0% {
    transform: translate(0, 0);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  40% {
    transform: translate(76px, -25px);
  }
  68% {
    opacity: 1;
  }
  80%,
  100% {
    transform: translate(152px, 0);
    opacity: 0;
  }
}
@keyframes flip {
  0%,
  32% {
    transform: scaleX(1);
  }
  16%,
  40%,
  100% {
    transform: scaleX(0);
  }
}
@keyframes light {
  0%,
  36% {
    transform: scale(0);
  }
  48% {
    transform: scale(0.85) rotate(45deg);
  }
  80%,
  100% {
    transform: scale(0.4) rotate(90deg);
  }
}
@keyframes ripple {
  from {
    opacity: 0.7;
  }
  to {
    transform: scale(1.65);
    opacity: 0;
  }
}
@keyframes burst {
  from {
    transform: translateY(-20px);
    opacity: 1;
  }
  to {
    transform: translateY(-32px);
    opacity: 0;
  }
}
</style>
