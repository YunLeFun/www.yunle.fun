<script setup lang="ts">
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
const content = ref('')
const reason = ref('other')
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
  <section class="ylf-card space-y-5 rounded-3xl p-5 sm:p-7">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-xl font-semibold">
        应用评价
      </h2>
      <AppButton v-if="user" color="neutral" variant="ghost" size="sm" icon="i-lucide-flag" label="举报应用" :disabled="busy" @click="setTarget(appKey)" />
      <AppButton v-else :to="{ path: '/login', query: { redirect: route.path } }" variant="soft" icon="i-lucide-log-in" label="登录后评价" />
    </div>
    <MarketFeedback v-if="!target" v-bind="{ error, notice }" />
    <AppButton v-if="!reviews && error && !target" variant="soft" icon="i-lucide-refresh-cw" label="重新加载" @click="run(load)" />
    <form v-if="user && reviews" class="space-y-3" @submit.prevent="save">
      <fieldset class="flex flex-wrap items-center gap-2" :disabled="busy">
        <legend class="sr-only">
          评分
        </legend>
        <label v-for="n in 5" :key="n" class="relative grid size-10 cursor-pointer place-items-center rounded-xl hover:bg-elevated">
          <input v-model="rating" class="peer sr-only" type="radio" name="rating" :value="n" :aria-label="`${n} 星`">
          <Icon name="i-lucide-star" aria-hidden="true" class="size-6 rounded-sm peer-focus-visible:ring-2 peer-focus-visible:ring-primary" :class="n <= rating ? 'text-amber-500' : 'text-dimmed'" />
        </label>
        <span class="text-sm text-muted">{{ rating }} 星</span>
      </fieldset>
      <textarea v-model.trim="content" :disabled="busy" required maxlength="1000" class="w-full rounded-xl border border-default bg-default p-3 focus-visible:outline-primary" aria-label="评价内容" placeholder="分享你的使用体验" />
      <div class="flex flex-wrap gap-2">
        <AppButton type="submit" label="提交评价" icon="i-lucide-send" :disabled="busy || !content" />
        <AppButton v-if="reviews.myReview && reviews.myReview.status !== 'deleted'" label="删除我的评价" icon="i-lucide-trash-2" color="error" variant="soft" :disabled="busy" @click="remove" />
      </div>
    </form>
    <p v-if="reviews && !reviews.reviews.length" class="text-sm text-muted">
      还没有公开评价。
    </p>
    <article v-for="item in reviews?.reviews" :key="item._id" class="space-y-2 border-t border-default pt-4">
      <div class="flex flex-wrap items-center gap-3">
        <strong class="min-w-0 truncate">{{ item.authorName }}</strong>
        <AppBadge icon="i-lucide-star" :label="`${item.rating} 星`" color="warning" />
        <AppButton v-if="user && reviews?.myReview?._id !== item._id" class="ml-auto" color="neutral" variant="ghost" size="sm" icon="i-lucide-flag" label="举报" :aria-label="`举报 ${item.authorName} 的评价`" :disabled="busy" @click="setTarget(item._id)" />
      </div>
      <p class="whitespace-pre-wrap break-words">
        {{ item.content }}
      </p>
    </article>
    <AppModal :open="!!target" :title="reportTitle" :dismissible="!busy" :close="!busy" @update:open="!$event && setTarget('')">
      <form class="space-y-4 p-6" @submit.prevent="report">
        <h2 class="text-lg font-semibold">
          {{ reportTitle }}
        </h2>
        <MarketFeedback :error="error" />
        <label class="grid gap-2 text-sm">举报原因
          <select v-model="reason" :disabled="busy" class="rounded-xl border border-default bg-default p-3 text-base"><option v-for="(label, key) in reportReasons" :key="key" :value="key">{{ label }}</option></select>
        </label>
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
