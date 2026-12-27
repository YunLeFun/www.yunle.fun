<script setup lang="ts">
import { getCloudJourneyPath } from '~/utils/cloud-journey'

const props = withDefaults(defineProps<{
  journey?: '/' | '/explore' | null
}>(), {
  journey: undefined,
})

// 位于默认布局内，以纯 CSS/SVG 呈现共享云海与铁轨叙事，零 WebGL 与布局测量开销。
const route = useRoute()
const journeyPath = computed(() => props.journey !== undefined ? props.journey : getCloudJourneyPath(route.path))
const enabled = computed(() => journeyPath.value !== null)
const root = useTemplateRef('root')
const paused = shallowRef(false)
const { traveling } = useCloudTravel()

let visibilityObserver: IntersectionObserver | undefined

onMounted(() => {
  if (!root.value || typeof IntersectionObserver === 'undefined')
    return
  visibilityObserver = new IntersectionObserver(([entry]) => {
    if (entry)
      paused.value = !entry.isIntersecting
  })
  visibilityObserver.observe(root.value)
})

onBeforeUnmount(() => {
  visibilityObserver?.disconnect()
})
</script>

<template>
  <div
    v-show="enabled"
    ref="root"
    class="cloud-journey"
    :class="{ 'is-paused': paused, 'is-traveling': traveling }"
    :data-journey="journeyPath ?? undefined"
    aria-hidden="true"
  >
    <!-- L0: 静态天空竖向渐变 -->
    <div class="cloud-journey__sky" />

    <!-- L1: 右上天体柔和环境光晕 -->
    <div class="cloud-journey__glow" />

    <!-- 相机容器：负责入场微景深、跃迁脉冲与去往 /explore 的降落视角 -->
    <div class="cloud-journey__camera">
      <!-- L2: 高空卷云薄缕（移动端隐藏以控合成层数 <= 4） -->
      <svg
        class="cloud-journey__drift cloud-journey__wisps"
        viewBox="0 0 1600 120"
        preserveAspectRatio="none"
      >
        <path
          d="M70 46 Q180 34 310 44 Q190 48 70 46 Z M420 26 Q555 16 690 25 Q560 29 420 26 Z M240 84 Q380 73 530 82 Q390 87 240 84 Z M870 46 Q980 34 1110 44 Q990 48 870 46 Z M1220 26 Q1355 16 1490 25 Q1360 29 1220 26 Z M1040 84 Q1180 73 1330 82 Q1190 87 1040 84 Z"
        />
      </svg>

      <!-- L3: 远景云海（三层纸雕剪影色带：右上受光切边 + 左斜纸层厚度） -->
      <svg
        class="cloud-journey__drift cloud-journey__bank cloud-journey__bank--far"
        viewBox="0 0 1600 220"
        preserveAspectRatio="none"
      >
        <defs>
          <path
            id="ylf-sky-far-lit"
            vector-effect="non-scaling-stroke"
            d="M0 118 C23.8 119.9 46.2 102.8 70 96 C98.9 87.8 126.1 73.7 155 74 C185.6 74.3 214.4 100.2 245 98 C272.2 96.1 297.8 69.5 325 62 C357.3 53.1 387.7 46.2 420 50 C450.6 53.6 479.4 74.6 510 84 C538.9 92.9 566.1 106.8 595 104 C622.2 101.4 647.8 71.3 675 68 C698.8 65.1 721.2 76.5 745 86 C763.7 93.5 781.3 116.5 800 118 C823.8 119.9 846.2 102.8 870 96 C898.9 87.8 926.1 73.7 955 74 C985.6 74.3 1014.4 100.2 1045 98 C1072.2 96.1 1097.8 69.5 1125 62 C1157.3 53.1 1187.7 46.2 1220 50 C1250.6 53.6 1279.4 74.6 1310 84 C1338.9 92.9 1366.1 106.8 1395 104 C1422.2 101.4 1447.8 71.3 1475 68 C1498.8 65.1 1521.2 76.5 1545 86 C1563.7 93.5 1581.3 116.5 1600 118 L1600 220 L0 220 Z"
          />
          <path
            id="ylf-sky-far-silver"
            vector-effect="non-scaling-stroke"
            d="M0 133 C23.8 133.4 46.2 109.8 70 103 C98.9 94.8 126.1 88.7 155 89 C185.6 89.3 214.4 108.6 245 105 C272.2 101.8 297.8 75.2 325 69 C357.3 61.6 387.7 59.8 420 65 C450.6 70 479.4 91 510 99 C538.9 106.6 566.1 115.2 595 111 C622.2 107 647.8 76.8 675 75 C698.8 73.4 721.2 90 745 101 C763.7 109.7 781.3 132.7 800 133 C823.8 133.4 846.2 109.8 870 103 C898.9 94.8 926.1 88.7 955 89 C985.6 89.3 1014.4 108.6 1045 105 C1072.2 101.8 1097.8 75.2 1125 69 C1157.3 61.6 1187.7 59.8 1220 65 C1250.6 70 1279.4 91 1310 99 C1338.9 106.6 1366.1 115.2 1395 111 C1422.2 107 1447.8 76.8 1475 75 C1498.8 73.4 1521.2 90 1545 101 C1563.7 109.7 1581.3 132.7 1600 133 L1600 220 L0 220 Z"
          />
          <path
            id="ylf-sky-far-shade"
            d="M0 152 C23.8 151.6 46.2 124.8 70 118 C98.9 109.8 126.1 107.7 155 108 C185.6 108.3 214.4 124.3 245 120 C272.2 116.2 297.8 89.6 325 84 C357.3 77.4 387.7 78.1 420 84 C450.6 89.6 479.4 110.7 510 118 C538.9 124.9 566.1 130.9 595 126 C622.2 121.4 647.8 91.1 675 90 C698.8 89 721.2 108.2 745 120 C763.7 129.3 781.3 152.3 800 152 C823.8 151.6 846.2 124.8 870 118 C898.9 109.8 926.1 107.7 955 108 C985.6 108.3 1014.4 124.3 1045 120 C1072.2 116.2 1097.8 89.6 1125 84 C1157.3 77.4 1187.7 78.1 1220 84 C1250.6 89.6 1279.4 110.7 1310 118 C1338.9 124.9 1366.1 130.9 1395 126 C1422.2 121.4 1447.8 91.1 1475 90 C1498.8 89 1521.2 108.2 1545 120 C1563.7 129.3 1581.3 152.3 1600 152 L1600 220 L0 220 Z"
          />
        </defs>
        <use href="#ylf-sky-far-lit" class="cloud-journey__paper-edge" transform="translate(-3 2)" />
        <use href="#ylf-sky-far-lit" class="cloud-journey__tone--far-lit cloud-journey__paper-rim" />
        <use href="#ylf-sky-far-silver" class="cloud-journey__paper-edge" transform="translate(-3 2)" />
        <use href="#ylf-sky-far-silver" class="cloud-journey__tone--far-silver cloud-journey__paper-rim--soft" />
        <use href="#ylf-sky-far-shade" class="cloud-journey__tone--far-shade" />
      </svg>

      <!-- 首页桌面端远景纸雕拱桥与云海小火车：为 /explore 的近景登车埋下叙事伏笔 -->
      <div class="cloud-journey__distant-rail">
        <div class="cloud-journey__distant-track">
          <div class="cloud-journey__distant-train">
            <span class="cloud-journey__distant-coach" />
            <span class="cloud-journey__distant-coach" />
            <span class="cloud-journey__distant-coach" />
            <span class="cloud-journey__distant-engine" />
          </div>
          <svg class="cloud-journey__distant-viaduct" viewBox="0 0 1600 40" preserveAspectRatio="none">
            <defs>
              <g id="ylf-distant-arch">
                <path d="M0 0 H160 V40 H142 V24 A62 18 0 0 0 18 24 V40 H0 Z" />
              </g>
            </defs>
            <use href="#ylf-distant-arch" x="0" />
            <use href="#ylf-distant-arch" x="160" />
            <use href="#ylf-distant-arch" x="320" />
            <use href="#ylf-distant-arch" x="480" />
            <use href="#ylf-distant-arch" x="640" />
            <use href="#ylf-distant-arch" x="800" />
            <use href="#ylf-distant-arch" x="960" />
            <use href="#ylf-distant-arch" x="1120" />
            <use href="#ylf-distant-arch" x="1280" />
            <use href="#ylf-distant-arch" x="1440" />
          </svg>
        </div>
      </div>

      <!-- L4: 中景日照云架（面向右上方光源的四层纸雕色带） -->
      <svg
        class="cloud-journey__drift cloud-journey__bank cloud-journey__bank--mid"
        viewBox="0 0 1600 240"
        preserveAspectRatio="none"
      >
        <defs>
          <path
            id="ylf-sky-mid-lit"
            vector-effect="non-scaling-stroke"
            d="M0 116 C19.3 117.8 35.8 93 55 82 C81.3 67.1 103.8 45.7 130 42 C163.3 37.3 191.8 45.9 225 58 C251.3 67.6 273.8 100.7 300 104 C329.8 107.7 355.3 89.9 385 78 C414.8 66.1 440.3 38.3 470 36 C503.3 33.4 531.8 52.3 565 64 C591.3 73.3 613.8 95 640 96 C669.8 97.1 695.3 66.3 725 70 C751.3 73.3 773.8 113.6 800 116 C819.3 117.8 835.8 93 855 82 C881.3 67.1 903.8 45.7 930 42 C963.3 37.3 991.8 45.9 1025 58 C1051.3 67.6 1073.8 100.7 1100 104 C1129.8 107.7 1155.3 89.9 1185 78 C1214.8 66.1 1240.3 38.3 1270 36 C1303.3 33.4 1331.8 52.3 1365 64 C1391.3 73.3 1413.8 95 1440 96 C1469.8 97.1 1495.3 66.3 1525 70 C1551.3 73.3 1573.8 113.6 1600 116 L1600 240 L0 240 Z"
          />
          <path
            id="ylf-sky-mid-silver"
            vector-effect="non-scaling-stroke"
            d="M0 136 C19.3 136.1 35.8 103.6 55 91 C81.3 73.8 103.8 53 130 51 C163.3 48.5 191.8 63.7 225 78 C251.3 89.3 273.8 122.5 300 124 C329.8 125.7 355.3 100.8 385 87 C414.8 73.2 440.3 45.5 470 45 C503.3 44.4 531.8 70.1 565 84 C591.3 95 613.8 115 640 116 C669.8 117.1 695.3 86.3 725 90 C751.3 93.3 773.8 135.8 800 136 C819.3 136.1 835.8 103.6 855 91 C881.3 73.8 903.8 53 930 51 C963.3 48.5 991.8 63.7 1025 78 C1051.3 89.3 1073.8 122.5 1100 124 C1129.8 125.7 1155.3 100.8 1185 87 C1214.8 73.2 1240.3 45.5 1270 45 C1303.3 44.4 1331.8 70.1 1365 84 C1391.3 95 1413.8 115 1440 116 C1469.8 117.1 1495.3 86.3 1525 90 C1551.3 93.3 1573.8 135.8 1600 136 L1600 240 L0 240 Z"
          />
          <path
            id="ylf-sky-mid-halftone"
            d="M0 154 C19.3 153.7 35.8 119 55 106 C81.3 88.2 103.8 67.5 130 66 C163.3 64 191.8 81.1 225 96 C251.3 107.7 273.8 141 300 142 C329.8 143.1 355.3 116.3 385 102 C414.8 87.7 440.3 60 470 60 C503.3 60 531.8 87.5 565 102 C591.3 113.4 613.8 133 640 134 C669.8 135.1 695.3 104.3 725 108 C751.3 111.3 773.8 154.4 800 154 C819.3 153.7 835.8 119 855 106 C881.3 88.2 903.8 67.5 930 66 C963.3 64 991.8 81.1 1025 96 C1051.3 107.7 1073.8 141 1100 142 C1129.8 143.1 1155.3 116.3 1185 102 C1214.8 87.7 1240.3 60 1270 60 C1303.3 60 1331.8 87.5 1365 102 C1391.3 113.4 1413.8 133 1440 134 C1469.8 135.1 1495.3 104.3 1525 108 C1551.3 111.3 1573.8 154.4 1600 154 L1600 240 L0 240 Z"
          />
          <path
            id="ylf-sky-mid-undercut"
            d="M0 190 C18.2 189.2 36.8 150.8 55 138 C79.8 120.5 105.3 98.9 130 98 C161.3 96.9 193.7 117.2 225 132 C249.8 143.6 275.3 177.7 300 178 C328.1 178.4 356.9 148.2 385 134 C413.1 119.8 441.9 91.4 470 92 C501.4 92.7 533.6 123.6 565 138 C589.8 149.4 615.3 169.1 640 170 C668 171.1 697 140.5 725 144 C749.8 147.1 775.3 191.1 800 190 C818.1 189.2 836.9 150.8 855 138 C879.8 120.5 905.3 98.9 930 98 C961.4 96.9 993.6 117.2 1025 132 C1049.8 143.6 1075.3 177.7 1100 178 C1128 178.4 1157 148.2 1185 134 C1213 119.8 1242 91.4 1270 92 C1301.3 92.7 1333.7 123.6 1365 138 C1389.8 149.4 1415.3 169.1 1440 170 C1468 171.1 1497 140.5 1525 144 C1549.8 147.1 1575.3 191.1 1600 190 L1600 240 L0 240 Z"
          />
        </defs>
        <use href="#ylf-sky-mid-lit" class="cloud-journey__paper-edge" transform="translate(-4 3)" />
        <use href="#ylf-sky-mid-lit" class="cloud-journey__tone--mid-lit cloud-journey__paper-rim" />
        <use href="#ylf-sky-mid-silver" class="cloud-journey__paper-edge" transform="translate(-4 3)" />
        <use href="#ylf-sky-mid-silver" class="cloud-journey__tone--mid-silver cloud-journey__paper-rim--soft" />
        <use href="#ylf-sky-mid-halftone" class="cloud-journey__paper-edge" transform="translate(-3 2)" />
        <use href="#ylf-sky-mid-halftone" class="cloud-journey__tone--mid-halftone" />
        <use href="#ylf-sky-mid-undercut" class="cloud-journey__tone--mid-undercut" />
      </svg>

      <!-- L5: 近景底座云涛 -->
      <div class="cloud-journey__bank-rush">
        <svg
          class="cloud-journey__drift cloud-journey__bank cloud-journey__bank--near"
          viewBox="0 0 1600 220"
          preserveAspectRatio="none"
        >
          <defs>
            <path
              id="ylf-sky-near-lit"
              vector-effect="non-scaling-stroke"
              d="M0 98 C27 93.5 48 72.5 75 64 C107.4 53.8 132.6 43.5 165 46 C197.4 48.5 222.6 66.9 255 78 C285.6 88.5 309.4 107.7 340 106 C372.4 104.1 397.6 79.5 430 68 C462.4 56.5 487.6 40.9 520 42 C554.2 43.1 580.8 63.7 615 74 C645.6 83.2 669.4 93.8 700 96 C719.8 97.4 735.2 83.6 755 84 C771.2 84.3 783.8 100.7 800 98 C827 93.5 848 72.5 875 64 C907.4 53.8 932.6 43.5 965 46 C997.4 48.5 1022.6 66.9 1055 78 C1085.6 88.5 1109.4 107.7 1140 106 C1172.4 104.1 1197.6 79.5 1230 68 C1262.4 56.5 1287.6 40.9 1320 42 C1354.2 43.1 1380.8 63.7 1415 74 C1445.6 83.2 1469.4 93.8 1500 96 C1519.8 97.4 1535.2 83.6 1555 84 C1571.2 84.3 1583.8 100.7 1600 98 L1600 220 L0 220 Z"
            />
            <path
              id="ylf-sky-near-silver"
              vector-effect="non-scaling-stroke"
              d="M0 106 C27 99.3 48 78.9 75 72 C107.4 63.8 132.6 59.7 165 64 C197.4 68.3 222.6 86.7 255 96 C285.6 104.7 309.4 117.5 340 114 C372.4 110.3 397.6 85.7 430 76 C462.4 66.3 487.6 57.2 520 60 C554.2 63 580.8 81.7 615 92 C645.6 101.2 669.4 111.8 700 114 C719.8 115.4 735.2 103.6 755 102 C771.2 100.7 783.8 110 800 106 C827 99.3 848 78.9 875 72 C907.4 63.8 932.6 59.7 965 64 C997.4 68.3 1022.6 86.7 1055 96 C1085.6 104.7 1109.4 117.5 1140 114 C1172.4 110.3 1197.6 85.7 1230 76 C1262.4 66.3 1287.6 57.2 1320 60 C1354.2 63 1380.8 81.7 1415 92 C1445.6 101.2 1469.4 111.8 1500 114 C1519.8 115.4 1535.2 103.6 1555 102 C1571.2 100.7 1583.8 110 1600 106 L1600 220 L0 220 Z"
            />
            <path
              id="ylf-sky-near-halftone"
              d="M0 124 C27 116.3 48 96.2 75 90 C107.4 82.5 132.6 81 165 86 C197.4 91 222.6 109.5 255 118 C285.6 126 309.4 136.2 340 132 C372.4 127.6 397.6 103 430 94 C462.4 85 487.6 78.5 520 82 C554.2 85.7 580.8 103.7 615 114 C645.6 123.2 669.4 133.8 700 136 C719.8 137.4 735.2 126.4 755 124 C771.2 122.1 783.8 128.6 800 124 C827 116.3 848 96.2 875 90 C907.4 82.5 932.6 81 965 86 C997.4 91 1022.6 109.5 1055 118 C1085.6 126 1109.4 136.2 1140 132 C1172.4 127.6 1197.6 103 1230 94 C1262.4 85 1287.6 78.5 1320 82 C1354.2 85.7 1380.8 103.7 1415 114 C1445.6 123.2 1469.4 133.8 1500 136 C1519.8 137.4 1535.2 126.4 1555 124 C1571.2 122.1 1583.8 128.6 1600 124 L1600 220 L0 220 Z"
            />
            <path
              id="ylf-sky-near-deep"
              d="M0 156 C25.5 147.9 49.5 127.3 75 122 C105.6 115.7 134.4 116.6 165 122 C195.6 127.4 224.4 146.7 255 154 C283.9 160.9 311.1 168.6 340 164 C370.6 159.1 399.4 133.8 430 126 C460.6 118.2 489.4 114 520 118 C552.3 122.2 582.7 140.3 615 150 C643.9 158.7 671.1 169.9 700 172 C718.7 173.3 736.3 163 755 160 C770.3 157.6 784.7 160.8 800 156 C825.5 147.9 849.5 127.3 875 122 C905.6 115.7 934.4 116.6 965 122 C995.6 127.4 1024.4 146.7 1055 154 C1083.9 160.9 1111.1 168.6 1140 164 C1170.6 159.1 1199.4 133.8 1230 126 C1260.6 118.2 1289.4 114 1320 118 C1352.3 122.2 1382.7 140.3 1415 150 C1443.9 158.7 1471.1 169.9 1500 172 C1518.7 173.3 1536.3 163 1555 160 C1570.3 157.6 1584.7 160.8 1600 156 L1600 220 L0 220 Z"
            />
          </defs>
          <use href="#ylf-sky-near-lit" class="cloud-journey__paper-edge" transform="translate(-5 4)" />
          <use href="#ylf-sky-near-lit" class="cloud-journey__tone--near-lit cloud-journey__paper-rim" />
          <use href="#ylf-sky-near-silver" class="cloud-journey__paper-edge" transform="translate(-4 3)" />
          <use href="#ylf-sky-near-silver" class="cloud-journey__tone--near-silver cloud-journey__paper-rim--soft" />
          <use href="#ylf-sky-near-halftone" class="cloud-journey__paper-edge" transform="translate(-4 3)" />
          <use href="#ylf-sky-near-halftone" class="cloud-journey__tone--near-halftone" />
          <use href="#ylf-sky-near-deep" class="cloud-journey__tone--near-deep" />
        </svg>
      </div>

      <!-- L6: 地平线低雾呼吸层 -->
      <div class="cloud-journey__veil" />
    </div>

    <!-- S: 静态可读性压暗保护层（不随相机缩放） -->
    <div class="cloud-journey__scrim" />

    <!-- F: 静态底部过渡，替代容器 mask-image 以免合成层整块重绘 -->
    <div class="cloud-journey__fade" />
  </div>
</template>

<style scoped>
.cloud-journey {
  position: absolute;
  z-index: 0;
  inset: 0 0 auto;
  height: clamp(46rem, 58vw, 50rem);
  overflow: clip;
  contain: layout style paint;
  pointer-events: none;
}

.cloud-journey[data-journey='/explore'] {
  height: clamp(23rem, 31vw, 26rem);
}

.cloud-journey__sky {
  position: absolute;
  inset: 0;
  background-image:
    var(--ylf-paper-grain),
    linear-gradient(180deg, var(--cloud-sky-top) 0%, var(--cloud-sky-horizon) 64%, var(--cloud-light) 100%);
  background-repeat: repeat, no-repeat;
  background-size:
    64px 64px,
    100% 100%;
}

.cloud-journey__glow {
  position: absolute;
  top: -6%;
  right: 11%;
  width: 46%;
  aspect-ratio: 4 / 3;
  background: radial-gradient(
    ellipse 52% 48% at 50% 45%,
    color-mix(in srgb, var(--cloud-light) 45%, transparent),
    transparent 72%
  );
  animation: cloud-sky-glow 12s ease-in-out infinite alternate;
}

.dark .cloud-journey__glow {
  opacity: 0.35;
  animation: none;
}

.cloud-journey__camera {
  position: absolute;
  inset: 0;
  perspective: 1200px;
  perspective-origin: 50% 72%;
  transform-origin: 50% 62%;
  transform: translate3d(0, 0, 0) scale(1);
  transition: transform 900ms cubic-bezier(0.22, 1, 0.36, 1);
}

.cloud-journey[data-journey='/explore'] .cloud-journey__camera {
  transform: translate3d(0, -10%, 0) scale(1.06);
}

.cloud-journey.is-traveling .cloud-journey__camera {
  animation: cloud-sky-travel 450ms ease-in-out;
}

.cloud-journey.is-traveling .cloud-journey__bank-rush {
  animation: cloud-sky-rush 450ms ease-in forwards;
}

.cloud-journey__drift {
  position: absolute;
  left: 0;
  width: 200%;
  max-width: none;
  display: block;
  will-change: transform;
}

.cloud-journey__wisps {
  top: 18%;
  height: 16%;
  fill: var(--cloud-sky-horizon);
  fill-opacity: 0.34;
  animation: cloud-sky-drift 300s linear infinite;
}

.cloud-journey__bank--far {
  bottom: 18%;
  height: 34%;
  animation:
    cloud-sky-drift 240s linear infinite,
    cloud-paper-popup var(--ylf-popup-duration) var(--ylf-popup-ease) backwards;
  transform-origin: 50% 100%;
}

.cloud-journey__distant-rail {
  position: absolute;
  inset: auto 0 32.5%;
  height: 3.4rem;
  opacity: 1;
  transform-origin: 50% 100%;
  animation: cloud-paper-popup var(--ylf-popup-duration) var(--ylf-popup-ease) 60ms backwards;
  transition: opacity 400ms var(--ylf-ease-standard);
}

.cloud-journey[data-journey='/explore'] .cloud-journey__distant-rail {
  opacity: 0;
}

.cloud-journey__distant-track {
  position: relative;
  height: 100%;
  transform: skewY(-2deg);
  transform-origin: left bottom;
}

.cloud-journey__distant-viaduct {
  position: absolute;
  inset: auto 0 0;
  width: 100%;
  height: 1.55rem;
  display: block;
  fill: color-mix(in srgb, var(--cloud-rail) 60%, var(--cloud-sky-horizon));
  opacity: 0.62;
  -webkit-mask-image: linear-gradient(to bottom, #000 35%, transparent 98%);
  mask-image: linear-gradient(to bottom, #000 35%, transparent 98%);
}

.cloud-journey__distant-train {
  position: absolute;
  bottom: 1.5rem;
  left: 34%;
  display: flex;
  opacity: 0.95;
  animation: cloud-sky-cross 90s ease-in-out infinite alternate;
}

.dark .cloud-journey__distant-train,
:root[data-sky-phase='night'] .cloud-journey__distant-train {
  opacity: 0.88;
  filter: drop-shadow(0 0 6px var(--ylf-paper-window-bloom));
}

.cloud-journey__distant-coach,
.cloud-journey__distant-engine {
  display: block;
  height: 29px;
  aspect-ratio: 128 / 56;
  background: url('~/assets/art/cloud-train.svg') 0 0 / 200% 100% no-repeat;
}

.cloud-journey__distant-engine {
  background-position: right top;
}

.cloud-journey__bank--mid {
  bottom: 6%;
  height: 34%;
  animation:
    cloud-sky-drift 157s linear infinite,
    cloud-paper-popup var(--ylf-popup-duration) var(--ylf-popup-ease) 120ms backwards;
  transform-origin: 50% 100%;
}

.cloud-journey__bank-rush {
  position: absolute;
  inset: 0;
  perspective: 1200px;
  perspective-origin: 50% 72%;
}

.cloud-journey__bank--near {
  bottom: -2%;
  height: 28%;
  animation:
    cloud-sky-drift 109s linear infinite,
    cloud-paper-popup var(--ylf-popup-duration) var(--ylf-popup-ease) 190ms backwards;
  transform-origin: 50% 100%;
}

/* 纸雕层叠边缘与逆光高光边（零滤镜，纯矢量路径）。 */
.cloud-journey__paper-edge {
  fill: color-mix(in srgb, var(--ylf-paper-shadow-color) 28%, var(--cloud-sky-horizon));
}

.dark .cloud-journey__paper-edge {
  fill: color-mix(in srgb, #080d22 52%, var(--cloud-deep));
}

.cloud-journey__paper-rim {
  stroke: var(--ylf-paper-rim);
  stroke-width: 1.6;
  stroke-opacity: 0.78;
}

.cloud-journey__paper-rim--soft {
  stroke: var(--ylf-paper-rim);
  stroke-width: 1.1;
  stroke-opacity: 0.45;
}

.dark .cloud-journey__paper-rim {
  stroke-opacity: 0.68;
}

/* 色带填充统一消费 --cloud-* 令牌并预先混入地平线天色，避免半透明叠加发灰 */
.cloud-journey__tone--far-lit {
  fill: color-mix(in srgb, var(--cloud-light) 71%, var(--cloud-sky-horizon));
}
.cloud-journey__tone--far-silver {
  fill: color-mix(
    in srgb,
    color-mix(in srgb, var(--cloud-shade) 54%, var(--cloud-light)) 71%,
    var(--cloud-sky-horizon)
  );
}
.cloud-journey__tone--far-shade {
  fill: color-mix(in srgb, var(--cloud-shade) 71%, var(--cloud-sky-horizon));
}

.cloud-journey__tone--mid-lit {
  fill: color-mix(in srgb, var(--cloud-light) 86%, var(--cloud-sky-horizon));
}
.cloud-journey__tone--mid-silver {
  fill: color-mix(
    in srgb,
    color-mix(in srgb, var(--cloud-shade) 54%, var(--cloud-light)) 86%,
    var(--cloud-sky-horizon)
  );
}
.cloud-journey__tone--mid-halftone {
  fill: color-mix(in srgb, var(--cloud-shade) 86%, var(--cloud-sky-horizon));
}
.cloud-journey__tone--mid-undercut {
  fill: color-mix(in srgb, var(--cloud-deep) 86%, var(--cloud-sky-horizon));
}

.cloud-journey__tone--near-lit {
  fill: color-mix(in srgb, var(--cloud-light) 92%, var(--cloud-sky-horizon));
}
.cloud-journey__tone--near-silver {
  fill: color-mix(
    in srgb,
    color-mix(in srgb, var(--cloud-shade) 54%, var(--cloud-light)) 92%,
    var(--cloud-sky-horizon)
  );
}
.cloud-journey__tone--near-halftone {
  fill: color-mix(in srgb, var(--cloud-shade) 92%, var(--cloud-sky-horizon));
}
.cloud-journey__tone--near-deep {
  fill: color-mix(in srgb, color-mix(in srgb, var(--cloud-deep) 54%, var(--cloud-rail)) 92%, var(--cloud-sky-horizon));
}

.cloud-journey__veil {
  position: absolute;
  inset: auto 0 8%;
  height: 18%;
  background: linear-gradient(
    to bottom,
    transparent,
    color-mix(in srgb, var(--cloud-light) 52%, transparent) 50%,
    transparent
  );
  animation: cloud-sky-breathe 14s ease-in-out infinite alternate;
}

.cloud-journey__scrim {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.cloud-journey[data-journey='/'] .cloud-journey__scrim {
  background: radial-gradient(
    ellipse 68% 66% at 18% 34%,
    var(--ylf-atmo-scrim) 0%,
    color-mix(in srgb, var(--ylf-atmo-scrim) 46%, transparent) 52%,
    transparent 78%
  );
}

.cloud-journey[data-journey='/explore'] .cloud-journey__scrim {
  inset: 0 0 auto;
  height: 12rem;
  background: linear-gradient(to bottom, rgb(6 40 88 / 68%), rgb(6 40 88 / 62%) 57%, transparent);
}

.cloud-journey__fade {
  position: absolute;
  inset: auto 0 0;
  height: 8rem;
  background: linear-gradient(to bottom, transparent, var(--ylf-atmo-page-bleed));
}

.cloud-journey[data-journey='/explore'] .cloud-journey__fade {
  height: 9rem;
  background: linear-gradient(to bottom, transparent, var(--ui-bg));
}

.cloud-journey.is-paused *,
.cloud-journey.is-paused *::before,
.cloud-journey.is-paused *::after {
  animation-play-state: paused !important;
}

@keyframes cloud-sky-drift {
  to {
    transform: translate3d(-50%, 0, 0);
  }
}

@keyframes cloud-sky-glow {
  from {
    opacity: 0.72;
  }
  to {
    opacity: 1;
  }
}

@keyframes cloud-sky-breathe {
  from {
    opacity: 0.38;
  }
  to {
    opacity: 0.62;
  }
}

@keyframes cloud-sky-cross {
  from {
    transform: translate3d(-10vw, 0, 0);
  }
  to {
    transform: translate3d(14vw, 0, 0);
  }
}

@keyframes cloud-sky-travel {
  50% {
    transform: scale(1.03) translate3d(0, 1%, 0);
  }
}

@keyframes cloud-sky-rush {
  to {
    transform: translate3d(-3vw, 0, 0);
  }
}

@keyframes cloud-paper-popup {
  0% {
    opacity: 0;
    translate: 0 22px;
    scale: 1 0.88;
    rotate: x -48deg;
  }
  35% {
    opacity: 1;
  }
  100% {
    opacity: 1;
    translate: 0 0;
    scale: 1 1;
    rotate: x 0deg;
  }
}

@media (max-width: 767px) {
  .cloud-journey[data-journey='/explore'] {
    height: 19.75rem;
  }

  .cloud-journey[data-journey='/'] {
    height: 43rem;
  }

  .cloud-journey__wisps {
    display: none;
  }

  .cloud-journey__distant-rail,
  .cloud-journey__distant-train {
    animation: none;
  }

  .cloud-journey__distant-train {
    left: 29%;
  }

  .cloud-journey__distant-coach,
  .cloud-journey__distant-engine {
    height: 20px;
  }

  /* 移动端将远景云静止并控制在 <= 4 个合成动画层 */
  .cloud-journey__bank--far {
    width: 160%;
    animation: none;
    will-change: auto;
  }

  .cloud-journey[data-journey='/'] .cloud-journey__scrim {
    background: linear-gradient(
      180deg,
      var(--ylf-atmo-scrim) 0%,
      color-mix(in srgb, var(--ylf-atmo-scrim) 52%, transparent) 38%,
      transparent 72%
    );
  }
}

@media (prefers-reduced-motion: reduce) {
  .cloud-journey *,
  .cloud-journey *::before,
  .cloud-journey *::after {
    animation: none !important;
    transition: none !important;
  }

  .cloud-journey__drift {
    will-change: auto;
  }
}
</style>
