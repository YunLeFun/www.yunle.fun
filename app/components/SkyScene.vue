<script setup lang="ts">
/**
 * 纸艺剧场 × 晴空光影背景 —— 统一消费四相 --cloud-* 令牌。
 *
 * 供会员卡、个人中心横幅、博客/日志横幅及首页 CTA 共用；
 * 彻底移除旧版圆形拼云与独立的粉橙落日色板，保证全站明暗与四相天色一致。
 */
withDefaults(defineProps<{
  theme?: 'light' | 'dark'
  /** 是否显示太阳与丁达尔光束（默认关闭，背景更干净） */
  sun?: boolean
  sunX?: string
  sunY?: string
  /** 保留兼容 prop（不再绘制圆形拼云，云景由上层纸雕云组件负责） */
  clouds?: 'full' | 'mini' | 'none'
}>(), {
  sun: false,
  sunX: '84%',
  sunY: '20%',
  clouds: 'none',
})

const rays = [-18, 6, 26, 44]
</script>

<template>
  <div
    class="ylf-skyscene ylf-sky-phase"
    :data-theme="theme"
    aria-hidden="true"
  >
    <!-- 阳光光晕 + 丁达尔光束（默认关闭，可按需开启 sun） -->
    <template v-if="sun">
      <div
        class="ylf-skyscene__sun-aura"
        :style="{ left: sunX, top: sunY }"
      />
      <div
        class="ylf-skyscene__sun-core"
        :style="{ left: sunX, top: sunY }"
      />
      <div
        v-for="(rot, i) in rays"
        :key="`ray-${i}`"
        class="ylf-ray ylf-skyscene__ray"
        :style="{
          left: sunX,
          top: sunY,
          transform: `translateX(-50%) rotate(${rot}deg)`,
          animationDuration: `${7 + i}s`,
          animationDelay: `${i * 0.6}s`,
        }"
      />
    </template>
  </div>
</template>

<style scoped>
/* 自成层叠上下文：内部光束的 z-index 不会盖到使用处的兄弟内容上 */
.ylf-skyscene {
  position: absolute;
  overflow: hidden;
  isolation: isolate;
  inset: 0;
  /* 底色已直接派生自四相 --cloud-*，关闭 .ylf-sky-phase 的重复叠色滤镜，只保留夜空星点 */
  --ylf-sky-tint: none;
  --ylf-sky-scene-background: linear-gradient(
    180deg,
    var(--cloud-sky-top) 0%,
    var(--cloud-sky-horizon) 68%,
    var(--cloud-light) 100%
  );
  --ylf-sky-scene-sun-core: #fffbe8;
  --ylf-sky-scene-sun-glow: color-mix(in srgb, var(--cloud-light) 85%, #fff6c8);
  --ylf-sky-scene-ray: color-mix(in srgb, var(--cloud-light) 65%, #fff);
  background-image: var(--ylf-paper-grain), var(--ylf-sky-scene-background);
  background-repeat: repeat, no-repeat;
  background-size:
    64px 64px,
    100% 100%;
}

.dark .ylf-skyscene:not([data-theme]),
.ylf-skyscene[data-theme='dark'] {
  --ylf-sky-scene-sun-core: #ffe5bd;
  --ylf-sky-scene-sun-glow: color-mix(in srgb, var(--cloud-light) 62%, #ffc58f);
  --ylf-sky-scene-ray: color-mix(in srgb, var(--cloud-light) 55%, #ffd9b0);
}

/* 显式指定 theme="light" / "dark" 时的独立兜底（如 MemberPass 独立预览） */
.ylf-skyscene[data-theme='light'] {
  --ylf-sky-scene-background: linear-gradient(180deg, #2f82e0 0%, #b7ddf6 68%, #f5faff 100%);
  --ylf-sky-scene-sun-core: #fffbe8;
  --ylf-sky-scene-sun-glow: rgba(255, 249, 222, 0.95);
  --ylf-sky-scene-ray: rgb(255, 252, 235);
}

.ylf-skyscene[data-theme='dark'] {
  --ylf-sky-scene-background: linear-gradient(180deg, #30375e 0%, #9a91b5 68%, #d3cadf 100%);
}

.ylf-skyscene__sun-aura {
  position: absolute;
  width: 360px;
  height: 360px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, var(--ylf-sky-scene-sun-glow) 0%, transparent 62%);
}

.ylf-skyscene__sun-core {
  position: absolute;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(
    circle,
    var(--ylf-sky-scene-sun-core) 0%,
    var(--ylf-sky-scene-sun-glow) 55%,
    transparent 72%
  );
  box-shadow: 0 0 60px 20px var(--ylf-sky-scene-sun-glow);
}

.ylf-skyscene__ray {
  position: absolute;
  width: 120px;
  height: 620px;
  transform-origin: top center;
  background: linear-gradient(color-mix(in srgb, var(--ylf-sky-scene-ray) 46%, transparent), transparent);
  clip-path: polygon(42% 0, 58% 0, 96% 100%, 4% 100%);
  filter: blur(7px);
  mix-blend-mode: screen;
}
</style>
