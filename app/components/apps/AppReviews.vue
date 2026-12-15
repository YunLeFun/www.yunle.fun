<script setup lang="ts">
import MarketDialog from '~/components/MarketDialog.vue'

import { reportReasons } from '~/utils/marketReports'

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
const target = ref('')
const reason = ref('other')
const detail = ref('')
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
  <section class="ylf-card space-y-4 rounded-3xl p-5 sm:p-7">
    <div class="flex items-center justify-between">
      <h2 class="text-xl font-semibold">
        应用评价
      </h2>
      <button v-if="user" class="text-sm text-muted" @click="target = appKey">
        举报应用
      </button>
      <NuxtLink v-else :to="{ path: '/login', query: { redirect: route.path } }" class="text-primary">登录后评价</NuxtLink>
    </div>
    <p v-if="error" role="alert">
      {{ error }}
    </p>
    <p v-if="notice" role="status">
      {{ notice }}
    </p>
    <form v-if="target" class="space-y-3 rounded-2xl bg-elevated p-4" @submit.prevent="report">
      <label>举报{{ target === appKey ? '应用' : '评价' }}
        <select v-model="reason" class="ml-2 rounded-lg bg-default p-2"><option v-for="(label, key) in reportReasons" :key="key" :value="key">{{ label }}</option></select>
      </label>
      <textarea v-model.trim="detail" class="w-full rounded-xl bg-default p-3" placeholder="补充说明（选填）" aria-label="举报说明" maxlength="500" />
      <button class="mr-4 text-primary" :disabled="busy">
        提交举报
      </button><button type="button" @click="target = ''">
        取消
      </button>
    </form>
    <form v-else-if="user && reviews" class="space-y-3" @submit.prevent="save">
      <label>评分<select v-model.number="rating" class="ml-2 rounded-lg bg-elevated p-2"><option v-for="n in 5" :key="n" :value="n">{{ n }} 星</option></select></label>
      <textarea v-model.trim="content" required maxlength="1000" class="w-full rounded-xl bg-elevated p-3" aria-label="评价内容" placeholder="分享你的使用体验" />
      <button class="mr-4 text-primary" :disabled="busy">
        提交评价
      </button>
      <button v-if="reviews.myReview && reviews.myReview.status !== 'deleted'" type="button" :disabled="busy" @click="remove">
        删除我的评价
      </button>
    </form>
    <p v-if="reviews && !reviews.reviews.length" class="text-sm text-muted">
      还没有公开评价。
    </p>
    <article v-for="item in reviews?.reviews" :key="item._id" class="space-y-2 border-t border-default pt-4">
      <div class="flex gap-3">
        <strong>{{ item.authorName }}</strong><span class="text-amber-500">{{ '★'.repeat(item.rating) }}</span>
        <button v-if="user && reviews?.myReview?._id !== item._id" class="ml-auto text-sm text-muted" @click="target = item._id">
          举报评价
        </button>
      </div>
      <p class="whitespace-pre-wrap break-words">
        {{ item.content }}
      </p>
    </article>
    <MarketDialog ref="dialog" />
  </section>
</template>
