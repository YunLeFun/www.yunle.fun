<script setup lang="ts">
import { liquidCard, liquidTile } from '~/components/ui/surface'

/**
 * 签到热力图日历（GitHub 贡献图风格）。
 *
 * 展示近一年每日签到：浅蓝=免费 1 云币、深蓝=会员 2 云币、金色=满 7 天里程碑、空=未签到。
 * 数据来自 getSignInHistory（coin_transactions 派生，可自愈）。日常云币由 app.vue 登录后
 * 自动领取，这里是历史回看 + 连续进度展示 + 手动兜底（内嵌 SignInButton）。
 */
const { user } = useTcbAuth()
const {
  restricted,
  status,
  currentStreak,
  longestStreak,
  weekProgress,
  weekLen,
  milestoneReward,
  history,
  historyVersion,
  historyReady,
  historyLoading,
  fetchStatus,
  fetchHistory,
} = useSignIn()

const syncing = ref(false)
let generation = 0
async function syncCalendar(force = false) {
  const request = ++generation
  if (!user.value)
    return
  syncing.value = true
  try {
    await Promise.all([fetchStatus(undefined, { force }), fetchHistory(undefined, { force })])
  }
  finally {
    if (request === generation)
      syncing.value = false
  }
}

onMounted(() => syncCalendar())
watch(() => user.value?.id, () => {
  syncCalendar()
})
watch(historyVersion, (v, old) => {
  if (v > old)
    fetchHistory(undefined, { force: true })
})

interface SignInHeatmapCell {
  idx: number
  future: boolean
  level: number
  milestone: boolean
  title: string
}

const DAY = 86_400_000
const CST_OFFSET = 8 * 60 * 60 * 1000
const WEEKS = 53
const WEEKDAY_LABELS = ['', '一', '', '三', '', '五', '']

/** CST 自然日序号 → YYYY-MM-DD（与后端 cstDateKey 对齐：idx*DAY 即该 CST 日的 UTC 午夜） */
function dateKeyOf(idx: number) {
  return new Date(idx * DAY).toISOString().slice(0, 10)
}

const grid = computed(() => {
  const map = new Map(history.value.map(d => [d.dateKey, d]))
  const todayIdx = Math.floor((Date.now() + CST_OFFSET) / DAY)
  const todayDow = new Date(todayIdx * DAY).getUTCDay()
  const firstSun = todayIdx - todayDow - (WEEKS - 1) * 7
  const weeks: SignInHeatmapCell[][] = []
  const monthRow = Array.from({ length: WEEKS }).fill('') as string[]
  let prevMonth = -1
  for (let c = 0; c < WEEKS; c++) {
    const colStart = firstSun + c * 7
    const m = new Date(colStart * DAY).getUTCMonth()
    if (m !== prevMonth) {
      monthRow[c] = `${m + 1}月`
      prevMonth = m
    }
    const col = []
    for (let r = 0; r < 7; r++) {
      const idx = colStart + r
      const dateKey = dateKeyOf(idx)
      const future = idx > todayIdx
      const rec = map.get(dateKey)
      const level = future ? -1 : rec ? (rec.coins >= 2 ? 2 : 1) : 0
      const milestone = !!rec?.milestone
      const title = future
        ? ''
        : `${dateKey} · ${rec ? `签到 +${rec.coins} 云币${rec.isMember ? '（会员双倍）' : ''}${milestone ? ' · 里程碑' : ''}` : '未签到'}`
      col.push({ idx, future, level, milestone, title })
    }
    weeks.push(col)
  }
  return { weeks, monthRow }
})

function cellClass(cell: Pick<SignInHeatmapCell, 'future' | 'level' | 'milestone'>) {
  if (cell.future)
    return 'sign-in-heatmap__cell--future'
  if (cell.milestone)
    return 'sign-in-heatmap__cell--milestone'
  return ['sign-in-heatmap__cell--empty', 'sign-in-heatmap__cell--level-1', 'sign-in-heatmap__cell--level-2'][cell.level] || 'sign-in-heatmap__cell--empty'
}

const scroller = useTemplateRef<HTMLElement>('scroller')
let scrollFrame = 0
function scrollToToday() {
  if (typeof requestAnimationFrame !== 'function') {
    if (scroller.value)
      scroller.value.scrollLeft = scroller.value.scrollWidth
    return
  }
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(() => {
    if (scroller.value)
      scroller.value.scrollLeft = scroller.value.scrollWidth
  })
}
onMounted(scrollToToday)
watch([historyReady, history], scrollToToday, { flush: 'post' })
onBeforeUnmount(() => {
  if (typeof cancelAnimationFrame === 'function')
    cancelAnimationFrame(scrollFrame)
})
</script>

<template>
  <TestAccountNotice v-if="restricted" feature="sign-in" />
  <div v-else :class="liquidCard" class="sign-in-panel space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <span :class="liquidTile" class="grid size-11 shrink-0 place-items-center rounded-2xl text-primary">
          <Icon name="i-lucide-calendar-days" class="size-6" />
        </span>
        <div>
          <h2 class="text-lg font-semibold">
            每日登录奖励
          </h2>
          <p v-if="status" class="text-sm text-muted">
            连续签到 <strong class="text-primary tabular-nums">{{ currentStreak }}</strong> 天
            <span v-if="longestStreak"> · 最长 {{ longestStreak }} 天</span>
          </p>
        </div>
      </div>
      <SignInButton />
    </div>

    <div v-if="status" class="space-y-2">
      <div class="flex flex-wrap justify-between gap-2 text-sm text-muted">
        <span class="tabular-nums">本周期 {{ weekProgress }}/{{ weekLen }}</span>
        <span>满 {{ weekLen }} 天额外奖励 +{{ milestoneReward }} 云币</span>
      </div>
      <div class="flex gap-1.5" aria-hidden="true">
        <span v-for="day in weekLen" :key="day" class="h-2 flex-1 rounded-full" :class="day <= weekProgress ? 'bg-primary' : 'bg-primary/10'" />
      </div>
    </div>
    <AppStatusRegion politeness="polite">
      <div v-if="!status || !historyReady" class="flex items-center justify-between gap-2 text-sm text-muted">
        <span>{{ syncing || historyLoading ? '正在同步签到信息…' : !status ? '签到状态暂时无法同步' : '签到日历暂时无法加载' }}</span>
        <AppButton v-if="!syncing && !historyLoading" variant="outline" color="neutral" size="sm" icon="i-lucide-refresh-cw" @click="syncCalendar(true)">
          重试
        </AppButton>
      </div>
    </AppStatusRegion>

    <!-- 热力图 -->
    <div
      v-if="historyReady"
      ref="scroller"
      class="overflow-x-auto pb-1"
      role="img"
      :aria-label="`近一年签到热力图，累计签到 ${history.length} 天`"
    >
      <div class="sign-in-heatmap__inner">
        <div class="sign-in-heatmap__months">
          <div class="sign-in-heatmap__weekday-spacer" />
          <div class="sign-in-heatmap__month-grid">
            <div v-for="(label, ci) in grid.monthRow" :key="ci" class="sign-in-heatmap__month">
              <span v-if="label" class="absolute left-0 top-0 whitespace-nowrap text-[10px] leading-none text-dimmed">{{ label }}</span>
            </div>
          </div>
        </div>

        <div class="sign-in-heatmap__body">
          <div class="sign-in-heatmap__weekday-labels">
            <span v-for="(w, i) in WEEKDAY_LABELS" :key="i" class="sign-in-heatmap__weekday-label">{{ w }}</span>
          </div>
          <div class="sign-in-heatmap__weeks">
            <div v-for="(col, ci) in grid.weeks" :key="ci" class="sign-in-heatmap__week">
              <div
                v-for="cell in col"
                :key="cell.idx"
                class="sign-in-heatmap__cell"
                :class="cellClass(cell)"
                :title="cell.title"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 图例 -->
    <div v-if="historyReady" class="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
      <div class="flex items-center gap-1.5">
        <span class="sign-in-heatmap__legend-cell sign-in-heatmap__cell--empty" />未签
        <span class="sign-in-heatmap__legend-cell sign-in-heatmap__cell--level-1" />+1
        <span class="sign-in-heatmap__legend-cell sign-in-heatmap__cell--level-2" />
        <span title="会员每日登录享双倍云币">+2 会员</span>
        <span class="mx-0.5 opacity-50">·</span>
        <span class="sign-in-heatmap__legend-cell sign-in-heatmap__cell--milestone" />
        <span :title="`连续满 ${weekLen} 天额外奖励 +${milestoneReward} 云币`">里程碑</span>
      </div>
      <span>近一年累计签到 {{ history.length }} 天</span>
    </div>
  </div>
</template>

<style scoped>
.sign-in-panel {
  background-image:
    radial-gradient(ellipse at top right, color-mix(in srgb, var(--ui-primary) 12%, transparent), transparent 60%),
    var(--ylf-liquid-sheen);
}

.sign-in-heatmap__inner {
  --sign-in-heatmap-gap: 3px;
  --sign-in-heatmap-weekday: 15px;

  width: 100%;
  min-width: 704px;
}

.sign-in-heatmap__months,
.sign-in-heatmap__body {
  display: grid;
  grid-template-columns: var(--sign-in-heatmap-weekday) minmax(0, 1fr);
  column-gap: var(--sign-in-heatmap-gap);
}

.sign-in-heatmap__months {
  margin-bottom: 0.25rem;
}

.sign-in-heatmap__month-grid,
.sign-in-heatmap__weeks {
  display: grid;
  grid-template-columns: repeat(53, minmax(0, 1fr));
  column-gap: var(--sign-in-heatmap-gap);
}

.sign-in-heatmap__month {
  position: relative;
  height: 0.75rem;
  min-width: 0;
}

.sign-in-heatmap__weekday-labels,
.sign-in-heatmap__week {
  display: flex;
  flex-direction: column;
  gap: var(--sign-in-heatmap-gap);
}

.sign-in-heatmap__weekday-label {
  display: flex;
  align-items: center;
  flex: 1;
  font-size: 10px;
  line-height: 1;
  color: var(--ui-text-dimmed);
}

.sign-in-heatmap__cell,
.sign-in-heatmap__legend-cell {
  border: 1px solid color-mix(in srgb, var(--ui-border) 72%, transparent);
  border-radius: 28%;
  background: color-mix(in srgb, var(--ui-primary) 7%, var(--ylf-surface));
  box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 52%, transparent);
}

.sign-in-heatmap__cell {
  width: 100%;
  aspect-ratio: 1;
  flex: none;
}

.sign-in-heatmap__legend-cell {
  width: 0.625rem;
  height: 0.625rem;
  flex: none;
}

.sign-in-heatmap__cell--future {
  border-style: dashed;
  background: color-mix(in srgb, var(--ui-bg-muted) 58%, transparent);
  opacity: 0.62;
}

.sign-in-heatmap__cell--level-1 {
  border-color: color-mix(in srgb, var(--ui-primary) 44%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-primary) 38%, var(--ylf-surface));
}

.sign-in-heatmap__cell--level-2 {
  border-color: color-mix(in srgb, var(--ui-primary) 82%, var(--ui-border));
  background: var(--ui-primary);
}

.sign-in-heatmap__cell--milestone {
  border-color: color-mix(in srgb, #d97706 70%, var(--ui-border));
  background: #f59e0b;
}

.dark .sign-in-heatmap__cell,
.dark .sign-in-heatmap__legend-cell {
  box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 12%, transparent);
}

.dark .sign-in-heatmap__cell--milestone {
  background: #f59e0b;
}
</style>
