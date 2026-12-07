<script setup lang="ts">
import type { Announcement, Announcements, PublishedContent } from '~~/shared/public-content'
import { announcementRevision, validatePublished, visibleAnnouncements } from '~~/shared/public-content'

const data = useState<PublishedContent | null>('public-content:announcements', () => null)
const dataFetchedAt = useState<number>('public-content:announcements:fetchedAt', () => 0)
const route = useRoute()
const dismissed = ref<Record<string, string>>({})
const ready = ref(false)
const now = ref(Date.now())
const storageKey = 'ylf:announcement-dismissals:v1'
const visible = computed(() => {
  if (!ready.value || !data.value)
    return []
  return visibleAnnouncements(data.value.content as Announcements, route.path, now.value)
    .filter(item => dismissed.value[item.id] !== announcementRevision(item))
})
function dismiss(item: Announcement) {
  dismissed.value = { ...dismissed.value, [item.id]: announcementRevision(item) }
  // Bound local storage even when old announcement IDs are never reused.
  dismissed.value = Object.fromEntries(Object.entries(dismissed.value).slice(-100))
  try {
    localStorage.setItem(storageKey, JSON.stringify(dismissed.value))
  }
  catch {
    /* The banner remains dismissed for this page when storage is unavailable. */
  }
}
let timer: ReturnType<typeof setInterval> | undefined
let revalidateTimer: ReturnType<typeof setTimeout> | undefined
let idleHandle: number | ReturnType<typeof setTimeout> | undefined
let idleUsesRic = false
const ANNOUNCEMENTS_CACHE_KEY = 'ylf:announcements-cache:v1'
const ANNOUNCEMENTS_CACHE_TTL_MS = 5 * 60 * 1000

function readCachedAnnouncements(): { data: PublishedContent, remainingMs: number } | null {
  if (typeof sessionStorage === 'undefined')
    return null
  try {
    const raw = sessionStorage.getItem(ANNOUNCEMENTS_CACHE_KEY)
    if (!raw)
      return null
    const parsed = JSON.parse(raw) as { savedAt?: unknown, data?: unknown } | null
    if (!parsed || typeof parsed.savedAt !== 'number')
      return null
    const remainingMs = ANNOUNCEMENTS_CACHE_TTL_MS - (Date.now() - parsed.savedAt)
    if (remainingMs <= 0)
      return null
    return {
      data: validatePublished(parsed.data, 'announcements'),
      remainingMs,
    }
  }
  catch {
    return null
  }
}

function writeCachedAnnouncements(value: PublishedContent): void {
  if (typeof sessionStorage === 'undefined')
    return
  try {
    sessionStorage.setItem(ANNOUNCEMENTS_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: value }))
  }
  catch {}
}

function scheduleRevalidate(delayMs: number) {
  clearTimeout(revalidateTimer)
  revalidateTimer = setTimeout(() => {
    revalidateTimer = undefined
    void loadAnnouncements()
  }, Math.max(0, delayMs))
}

async function loadAnnouncements() {
  try {
    const raw = await $fetch<unknown>('/api/public-content/announcements', {
      query: { optional: '1' },
      retry: 0,
    })
    if (raw) {
      const validated = validatePublished(raw, 'announcements')
      data.value = validated
      dataFetchedAt.value = Date.now()
      writeCachedAnnouncements(validated)
      scheduleRevalidate(ANNOUNCEMENTS_CACHE_TTL_MS)
    }
  }
  catch {
    // Announcements are progressive; keep page clean if temporarily unavailable.
  }
}

onMounted(() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (saved && typeof saved === 'object' && !Array.isArray(saved))
      dismissed.value = Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === 'string').slice(-100))
  }
  catch {
    dismissed.value = {}
  }
  now.value = Date.now()
  ready.value = true
  timer = setInterval(() => {
    now.value = Date.now()
  }, 30_000)

  if (!data.value) {
    const cached = readCachedAnnouncements()
    if (cached) {
      data.value = cached.data
      dataFetchedAt.value = Date.now() - (ANNOUNCEMENTS_CACHE_TTL_MS - cached.remainingMs)
      scheduleRevalidate(cached.remainingMs)
    }
  }
  else {
    const remainingMs = ANNOUNCEMENTS_CACHE_TTL_MS - (Date.now() - dataFetchedAt.value)
    if (remainingMs <= 0)
      data.value = null
    else
      scheduleRevalidate(remainingMs)
  }

  if (!data.value) {
    if (typeof requestIdleCallback === 'function') {
      idleUsesRic = true
      idleHandle = requestIdleCallback(() => {
        idleHandle = undefined
        void loadAnnouncements()
      }, { timeout: 2500 })
    }
    else {
      idleUsesRic = false
      idleHandle = setTimeout(() => {
        idleHandle = undefined
        void loadAnnouncements()
      }, 400)
    }
  }
})
onUnmounted(() => {
  clearInterval(timer)
  clearTimeout(revalidateTimer)
  if (idleHandle !== undefined) {
    if (idleUsesRic && typeof cancelIdleCallback === 'function')
      cancelIdleCallback(idleHandle as number)
    else
      clearTimeout(idleHandle as ReturnType<typeof setTimeout>)
  }
})
</script>

<template>
  <aside v-if="visible.length" aria-label="站点公告" class="border-b border-default bg-muted">
    <AppContainer>
      <section v-for="item in visible" :key="item.id" class="flex items-start gap-3 py-3 text-sm">
        <Icon name="i-lucide-megaphone" class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <div class="min-w-0 flex-1 break-words">
          <strong>{{ item.title }}</strong>
          <p v-if="item.body" class="mt-1 whitespace-pre-wrap text-muted">
            {{ item.body }}
          </p>
          <a v-if="item.url" :href="item.url" class="mt-1 inline-block text-primary underline underline-offset-4">{{ item.linkLabel }}</a>
        </div>
        <button type="button" :aria-label="`关闭公告：${item.title}`" class="flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary" @click="dismiss(item)">
          <Icon name="i-lucide-x" class="size-4" aria-hidden="true" />
        </button>
      </section>
    </AppContainer>
  </aside>
</template>
