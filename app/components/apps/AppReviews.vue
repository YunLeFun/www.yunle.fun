<script setup lang="ts">
import { StarIcon } from '@lucide/vue'
import MarketDialog from '~/components/MarketDialog.vue'
import { reportReasons } from '~/utils/marketReports'

import MarketFeedback from './MarketFeedback.vue'

interface Review { _id: string, rating: number, content: string, authorName: string, status?: string }
interface Reviews { reviews: Review[], myReview: Review | null }
const props = defineProps<{ appKey: string }>()
const api = useMarket()
const { user } = useTcbAuth()
const route = useRoute()
const { busy, run, notice, error } = useMarketAction()
const dialog = ref<InstanceType<typeof MarketDialog>>()
const reviews = ref<Reviews>()
const rating = ref(5)
const previewRating = ref(0)
const activeRating = computed(() => previewRating.value || rating.value)
const ratingLabels = ['很不满意', '不太满意', '一般', '满意', '很满意']
const empty = computed(() => reviews.value?.reviews.length === 0)
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.path } }))
const content = ref('')
const reason = ref('other')
const reasons = Object.entries(reportReasons).map(([value, label]) => ({ value, label }))
const detail = ref('')
const target = ref('')
const reportTitle = computed(() => target.value === props.appKey ? '举报应用' : '举报评价')
function setTarget(id: string) {
  if (busy.value)
    return
  error.value = notice.value = detail.value = ''
  reason.value = 'other'
  target.value = id
}
async function load() {
  const { data } = await api<{ data: Reviews }>(`reviews?appKey=${encodeURIComponent(props.appKey)}`, { anonymous: !user.value })
  reviews.value = data
  const mine = data.myReview
  content.value = mine && mine.status !== 'deleted' ? mine.content : ''
  rating.value = mine?.rating || 5
}
onMounted(() => run(load))
function save() {
  run(async () => {
    await api('reviews', { body: { appKey: props.appKey, content: content.value, rating: rating.value } })
    await load()
  }, '评价已提交')
}
async function remove() {
  const mine = reviews.value?.myReview
  if (mine && await dialog.value?.ask('删除你的评价？')) {
    run(async () => {
      await api(`reviews/${encodeURIComponent(mine._id)}`, { method: 'DELETE' })
      await load()
    }, '评价已删除')
  }
}
function report() {
  run(async () => {
    await api('reports', { body: { appKey: props.appKey, targetId: target.value, targetType: target.value === props.appKey ? 'app' : 'review', reason: reason.value, detail: detail.value } })
    target.value = detail.value = ''
  }, '举报已提交，可在「我的举报」查看进度。')
}
</script>

<template>
  <section id="reviews" aria-labelledby="reviews-title" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="reviews-title" class="app-detail-label mb-0!">
        应用评价
      </h2>
      <AppButton v-if="user" color="neutral" variant="ghost" size="sm" icon="i-lucide-flag" label="举报应用" :disabled="busy" @click="setTarget(appKey)" />
      <AppButton v-else-if="reviews && !empty" :to="loginLink" variant="soft" size="sm" icon="i-lucide-pencil-line" label="登录后评价" />
    </div>
    <MarketFeedback :error="target ? '' : error" :notice="target ? '' : notice" />
    <AppButton v-if="!reviews && error && !target" variant="soft" icon="i-lucide-refresh-cw" label="重新加载" @click="run(load)" />
    <AppStatusRegion politeness="polite">
      <p v-if="!reviews && !error && !target" class="py-6 text-sm text-muted">
        正在加载评价…
      </p>
    </AppStatusRegion>
    <div v-if="empty && !user" class="review-invite flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[var(--ylf-radius)] border border-default p-5 sm:p-6">
      <div class="flex min-w-0 flex-1 items-center gap-4">
        <span aria-hidden="true" class="review-invite__art">
          <Icon name="i-lucide-messages-square" class="size-8" />
          <StarIcon class="absolute -top-1 -right-1 size-5 -rotate-12 fill-amber-300 text-amber-500" />
        </span>
        <div>
          <p class="text-sm font-semibold text-highlighted">
            还没有公开评价
          </p>
          <p class="mt-1 text-sm leading-relaxed text-muted">
            哪个功能最实用？说说你的体验。
          </p>
        </div>
      </div>
      <AppButton :to="loginLink" variant="soft" icon="i-lucide-pencil-line" label="登录后评价" class="w-full sm:w-auto" />
    </div>
    <form v-if="user && reviews" class="space-y-3 rounded-[var(--ylf-radius)] border border-default bg-default p-4 sm:p-5" @submit.prevent="save">
      <fieldset class="flex min-w-0 flex-wrap items-center gap-2" :disabled="busy" @keydown="previewRating = 0">
        <legend class="sr-only">
          评分
        </legend>
        <div class="flex" @mouseleave="previewRating = 0">
          <label
            v-for="n in 5"
            :key="n"
            class="relative grid size-10 cursor-pointer place-items-center"
            @mouseenter="previewRating = n"
            @click="previewRating = 0"
          >
            <input v-model="rating" class="peer sr-only" type="radio" name="rating" :value="n" :aria-label="`${n} 星`">
            <StarIcon
              aria-hidden="true"
              class="size-6 rounded-sm peer-focus-visible:ring-2 peer-focus-visible:ring-primary motion-safe:transition-colors"
              :class="n <= activeRating ? 'fill-amber-400 text-amber-500' : 'text-dimmed'"
            />
          </label>
        </div>
        <span class="text-sm text-muted">{{ ratingLabels[activeRating - 1] }}</span>
      </fieldset>
      <textarea v-model.trim="content" :disabled="busy" required maxlength="1000" class="block w-full rounded-xl border border-default bg-default p-3 focus-visible:outline-primary" rows="3" aria-label="评价内容" placeholder="哪些功能帮到了你？还有什么可以改进？" />
      <div class="flex flex-wrap items-center gap-2">
        <span class="mr-auto text-xs text-muted tabular-nums">{{ content.length }} / 1000</span>
        <AppButton v-if="reviews.myReview && reviews.myReview.status !== 'deleted'" label="删除我的评价" icon="i-lucide-trash-2" color="error" variant="ghost" size="sm" :disabled="busy" @click="remove" />
        <AppButton type="submit" label="提交评价" icon="i-lucide-send" :disabled="busy || !content" />
      </div>
    </form>
    <article v-for="item in reviews?.reviews" :key="item._id" class="space-y-2 border-t border-default pt-4">
      <div class="flex flex-wrap items-center gap-3">
        <strong class="min-w-0 truncate text-sm text-highlighted">{{ item.authorName }}</strong>
        <span class="flex gap-0.5" role="img" :aria-label="`${item.rating} 星`">
          <StarIcon v-for="n in 5" :key="n" aria-hidden="true" class="size-4" :class="n <= item.rating ? 'fill-amber-400 text-amber-500' : 'text-dimmed'" />
        </span>
        <AppButton v-if="user && reviews?.myReview?._id !== item._id" class="ml-auto" color="neutral" variant="ghost" size="sm" icon="i-lucide-flag" label="举报" :aria-label="`举报 ${item.authorName} 的评价`" :disabled="busy" @click="setTarget(item._id)" />
      </div>
      <p class="text-sm leading-relaxed whitespace-pre-wrap break-words">
        {{ item.content }}
      </p>
    </article>
    <AppModal :open="!!target" :title="reportTitle" :dismissible="!busy" :close="!busy" @update:open="!$event && setTarget('')">
      <form class="space-y-4 p-6" @submit.prevent="report">
        <h2 class="text-lg font-semibold">
          {{ reportTitle }}
        </h2>
        <MarketFeedback :error="error" />
        <AppFormField label="举报原因">
          <AppSelect v-model="reason" :items="reasons" :disabled="busy" />
        </AppFormField>
        <textarea v-model.trim="detail" :disabled="busy" class="w-full rounded-xl border border-default bg-default p-3" placeholder="补充说明（选填）" aria-label="举报说明" maxlength="500" />
        <div class="flex flex-wrap justify-end gap-2">
          <AppButton color="neutral" variant="outline" icon="i-lucide-x" label="取消" :disabled="busy" @click="setTarget('')" />
          <AppButton type="submit" icon="i-lucide-flag" label="提交举报" :loading="busy" />
        </div>
      </form>
    </AppModal>
    <MarketDialog ref="dialog" />
  </section>
</template>

<style scoped>
.review-invite {
  background: linear-gradient(
    105deg,
    color-mix(in srgb, var(--app-accent) 7%, var(--ylf-surface)),
    var(--ylf-surface) 70%
  );
}

.review-invite__art {
  position: relative;
  display: grid;
  flex: none;
  width: 3.25rem;
  height: 3.25rem;
  place-items: center;
  border-radius: 36%;
  background: color-mix(in srgb, var(--app-accent) 12%, transparent);
  color: color-mix(in srgb, var(--app-accent) 70%, var(--ui-text-highlighted));
  transform: rotate(-6deg);
}
</style>
