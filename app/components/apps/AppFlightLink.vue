<template>
  <a href="#cloud-flight" class="apps-flight-link">
    <span class="apps-flight-link__tag">
      云端直飞
      <Icon name="i-lucide-arrow-down" aria-hidden="true" />
    </span>
    <svg class="apps-flight-link__art" viewBox="0 0 156 114" fill="none" aria-hidden="true">
      <path
        class="apps-flight-link__trail"
        d="M-209 101C-158 129-75 99-84 69C-90 48-132 68-111 89C-95 105-38 96 21 65"
        stroke="white" stroke-opacity=".8" stroke-width="1.6" stroke-dasharray="4 6" stroke-linecap="round"
      />
      <path class="apps-flight-link__cord" d="M72 65Q64 95 96 114Q93 86 72 65Z" stroke="#ffc855" stroke-width="2.2" />
      <PaperPlane width="122" height="81" />
      <path class="apps-flight-link__glints" fill="#ffdf78" d="M150-15q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9M136-2q1 6 5 7-4 1-5 7-1-6-5-7 4-1 5-7" />
    </svg>
  </a>
</template>

<style scoped>
.apps-flight-link {
  display: inline-flex;
  align-items: center;
  color: white;
  white-space: nowrap;
  border-radius: 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.apps-flight-link__tag {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.75rem;
}

.apps-flight-link__art {
  width: 2.5rem;
  order: -1;
  overflow: visible;
  pointer-events: none;
}

.apps-flight-link__art :deep(svg) {
  pointer-events: visiblePainted;
}

.apps-flight-link:focus-visible {
  outline: 2px solid white;
  outline-offset: 5px;
}

@media (min-width: 768px) {
  .apps-flight-link {
    position: absolute;
    top: 61%;
    left: 77%;
    color: #173455;
    font-size: clamp(0.9375rem, 1.2vw, 1.0625rem);
    filter: drop-shadow(-2px 6px 7px rgb(14 50 110 / 22%));
  }

  .apps-flight-link__tag {
    position: relative;
    transform-origin: 1rem 50%;
    rotate: -7deg;
    padding: 0 0.875rem 0 2rem;
    border-radius: 0.625rem;
    background:
      var(--ylf-paper-grain) 0 0 / 64px 64px,
      #fffcf5;
    box-shadow: inset 0 -2px #dbe5f2;
  }

  .apps-flight-link__tag::before {
    content: '';
    position: absolute;
    left: 0.625rem;
    width: 0.75rem;
    aspect-ratio: 1;
    border-radius: 50%;
    border: 3px solid #ffc855;
    background: #3b679d;
  }

  /* 以吊牌孔为锚点，机翼和挂绳随视口等比缩放，航迹不占点击区域。 */
  .apps-flight-link__art {
    position: absolute;
    bottom: 50%;
    left: 1rem;
    width: min(12.5vw, 11.375rem);
    max-width: none;
    translate: -61.54% 0;
  }

  .apps-flight-link__trail {
    mask-image: linear-gradient(to right, transparent, black 40%);
    mask-size: 100% 100%;
    mask-origin: fill-box;
    mask-clip: fill-box;
  }

  .apps-flight-link:is(:hover, :focus-visible) .apps-flight-link__tag {
    background-color: #ffe593;
  }
}

@media (max-width: 767px) {
  .apps-flight-link__trail,
  .apps-flight-link__glints,
  .apps-flight-link__cord {
    display: none;
  }

  .apps-flight-link__art {
    translate: 0 8%;
  }

  .apps-flight-link:is(:hover, :focus-visible) {
    background: rgb(255 255 255 / 15%);
  }
}

@media (max-width: 375px) {
  .apps-flight-link {
    font-size: 0.8125rem;
  }

  .apps-flight-link__art {
    width: 2rem;
  }

  .apps-flight-link__tag :deep(.iconify) {
    display: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .apps-flight-link,
  .apps-flight-link__tag {
    transition:
      translate 360ms var(--ylf-ease-spring),
      rotate 360ms var(--ylf-ease-spring);
  }

  .apps-flight-link:is(:hover, :focus-visible) {
    translate: 3px -4px;
  }

  .apps-flight-link:is(:hover, :focus-visible) .apps-flight-link__tag {
    rotate: 0deg;
  }
}
</style>
