<script setup lang="ts">
import {
  ArrowRightIcon,
  AtSignIcon,
  CameraIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  IdCardIcon,
  ImageUpIcon,
  MarsIcon,
  PencilIcon,
  UserRoundIcon,
  VenusIcon,
} from '@lucide/vue'
import YlfCuteCloud from '@yunlefun/vue/components/YlfCuteCloud.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { accountLabel } from '~/utils/displayName'
import { isTemporaryUsername } from '~/utils/username'

const props = withDefaults(defineProps<{
  startEditing?: boolean
  openUsernameModal?: boolean
}>(), {
  startEditing: false,
  openUsernameModal: false,
})

const emit = defineEmits<{
  editFinished: []
  usernameModalHandled: []
}>()

const tcbAuth = useTcbAuth()
const { user, fetchUser } = tcbAuth
const accountName = computed(() => accountLabel(user.value))
const profileLoadFailed = computed(() => Boolean(tcbAuth.profileLoadFailed?.value))
const authLoading = computed(() => Boolean(tcbAuth.loading?.value))
const profileApi = useUserProfile()
const upsertMyProfile = profileApi.upsertMyProfile
const syncRestricted = computed(() => Boolean(profileApi.syncRestricted?.value))
const { uploadAvatar } = useAvatarUpload()
const toast = useAppToast()

const editing = ref(false)
const saving = ref(false)
let editRevision = 0
onBeforeUnmount(() => {
  editRevision++
})
const form = reactive({
  nickname: '',
  avatar: '',
  description: '',
  gender: '' as '' | 'MALE' | 'FEMALE',
})

const NICKNAME_MIN_LENGTH = 2
const NICKNAME_MAX_LENGTH = 32
const DESCRIPTION_MAX_LENGTH = 200

const genderOptions = [
  { label: '保密', value: 'PRIVATE', icon: EyeOffIcon },
  { label: '男', value: 'MALE', icon: MarsIcon },
  { label: '女', value: 'FEMALE', icon: VenusIcon },
]

const genderSelection = computed({
  get: () => form.gender || 'PRIVATE',
  set: (value: string) => {
    form.gender = value === 'PRIVATE' ? '' : value as 'MALE' | 'FEMALE'
  },
})

const nicknameError = computed(() => {
  const nickname = form.nickname.trim()
  if (!nickname)
    return '请输入昵称'
  const length = Array.from(nickname).length
  if (length < NICKNAME_MIN_LENGTH)
    return `昵称至少 ${NICKNAME_MIN_LENGTH} 个字符`
  if (length > NICKNAME_MAX_LENGTH)
    return `昵称不能超过 ${NICKNAME_MAX_LENGTH} 个字符`
  return ''
})

const genderValue = computed(() => user.value?.gender || 'PRIVATE')

const genderLabel = computed(() => {
  const opt = genderOptions.find(o => o.value === genderValue.value)
  return opt?.label || '保密'
})

const normalizedNickname = computed(() => form.nickname.trim())

const hasChanges = computed(() =>
  normalizedNickname.value !== (user.value?.nickname || '')
  || form.avatar !== (user.value?.avatar || '')
  || form.description !== (user.value?.description || '')
  || form.gender !== (user.value?.gender || ''),
)

// 头像上传相关
const avatarInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const uploadProgress = ref(0)

// 裁剪弹窗相关
const showCropper = ref(false)
const cropFile = ref<File | null>(null)
const avatarActionLabel = computed(() =>
  form.avatar || user.value?.avatar ? '更换头像' : '上传头像',
)

const AVATAR_MAX_SIZE = 10 * 1024 * 1024 // 原图限制放宽到 10MB（裁剪后会压缩）
const AVATAR_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp'

function triggerAvatarUpload() {
  avatarInput.value?.click()
}

function handleAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file)
    return

  // 校验文件大小
  if (file.size > AVATAR_MAX_SIZE) {
    toast.add({ title: '文件过大', description: '图片不能超过 10MB', color: 'error' })
    input.value = ''
    return
  }

  // 校验文件类型
  if (!AVATAR_ACCEPT.split(',').includes(file.type)) {
    toast.add({ title: '格式错误', description: '仅支持 JPG、PNG、GIF 或 WebP 图片', color: 'error' })
    input.value = ''
    return
  }

  // 打开裁剪弹窗
  cropFile.value = file
  showCropper.value = true
  input.value = ''
}

async function handleCropConfirm(croppedFile: File) {
  const started = editRevision
  try {
    uploading.value = true
    uploadProgress.value = 0

    uploadProgress.value = 20
    const avatarUrl = await uploadAvatar(croppedFile)
    if (editRevision !== started)
      return
    uploadProgress.value = 100

    form.avatar = avatarUrl
    toast.add({ title: '上传成功', description: '头像已上传，点击保存生效', color: 'success' })
  }
  catch {
    if (editRevision !== started)
      return
    toast.add({
      title: '上传失败',
      description: '请稍后重试',
      color: 'error',
    })
  }
  finally {
    if (editRevision === started) {
      uploading.value = false
      uploadProgress.value = 0
      cropFile.value = null
    }
  }
}

// 用户名设置相关
const showUsernameModal = ref(false)

// 系统临时用户名允许用户自行替换一次；用户确认后的正式用户名不可修改。
const hasUsername = computed(() => !!user.value?.login)
const publicProfilePath = computed(() => getPublicProfilePath(user.value, null))
const hasTemporaryUsername = computed(() => isTemporaryUsername(user.value?.login))
const canChangeUsername = computed(() => !profileLoadFailed.value && (!hasUsername.value || hasTemporaryUsername.value))

function openUsernameModal() {
  if (syncRestricted.value || profileLoadFailed.value || !canChangeUsername.value)
    return
  showUsernameModal.value = true
}

watch(profileLoadFailed, (failed) => {
  if (failed)
    showUsernameModal.value = false
})

function retryProfileLoad() {
  return fetchUser?.()
}

watch(() => props.openUsernameModal, (requested) => {
  if (!requested)
    return
  if (canChangeUsername.value && !syncRestricted.value)
    showUsernameModal.value = true
  emit('usernameModalHandled')
}, { immediate: true, flush: 'post' })

function resetForm() {
  form.nickname = user.value?.nickname || ''
  form.avatar = user.value?.avatar || ''
  form.description = user.value?.description || ''
  form.gender = user.value?.gender || ''
}

function discardEdits() {
  editRevision++
  saving.value = false
  uploading.value = false
  showCropper.value = false
  cropFile.value = null
  resetForm()
}

watch(user, (u, prev) => {
  // Only re-sync form state when not actively editing, or when switching accounts,
  // so updating the username in edit mode never discards unsaved profile edits.
  if (prev && u?.id !== prev.id) {
    showUsernameModal.value = false
    discardEdits()
  }
  else if (!editing.value || u?.id !== prev?.id) {
    resetForm()
  }
}, { immediate: true, flush: 'sync' })

function startEdit() {
  resetForm()
  editing.value = true
}

function cancelEdit() {
  discardEdits()
  editing.value = false
  emit('editFinished')
}

watch(() => props.startEditing, (requested) => {
  if (requested && !editing.value) {
    startEdit()
  }
  else if (!requested && editing.value) {
    discardEdits()
    editing.value = false
  }
}, { immediate: true })

async function save() {
  if (saving.value || uploading.value || nicknameError.value || !user.value?.id)
    return

  const started = editRevision
  try {
    saving.value = true
    const profileUpdate: {
      nickname?: string
      avatar?: string | null
      description?: string
    } = {}

    if (normalizedNickname.value !== (user.value?.nickname || '')) {
      profileUpdate.nickname = normalizedNickname.value
    }
    if (form.avatar !== (user.value?.avatar || '')) {
      profileUpdate.avatar = form.avatar || null
    }
    if (form.description !== (user.value?.description || '')) {
      profileUpdate.description = form.description
    }

    if (Object.keys(profileUpdate).length === 0) {
      editing.value = false
      emit('editFinished')
      return
    }

    const synced = await upsertMyProfile(profileUpdate)
    if (editRevision !== started)
      return
    if (!synced)
      throw new Error('个人资料保存失败，请稍后重试')

    await fetchUser()
    if (editRevision !== started)
      return
    editing.value = false
    emit('editFinished')

    toast.add({
      title: '保存成功',
      description: '个人资料已更新',
      color: 'success',
    })
  }
  catch {
    if (editRevision !== started)
      return
    toast.add({
      title: '保存失败',
      description: '个人资料保存失败，请稍后重试',
      color: 'error',
    })
  }
  finally {
    if (editRevision === started)
      saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <TestAccountNotice v-if="syncRestricted" feature="profile-sync" />
    <form
      v-if="editing"
      aria-label="编辑个人资料"
      class="ylf-profile-editor overflow-hidden rounded-[var(--ylf-radius-lg)]"
      @submit.prevent="save"
    >
      <header class="ylf-profile-editor__divider flex items-start justify-between gap-4 border-b px-5 py-5 sm:px-7 sm:py-6">
        <div class="flex min-w-0 items-start gap-3">
          <span class="ylf-icon-tile mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl">
            <IdCardIcon />
          </span>
          <div>
            <h2 class="font-heading text-lg font-semibold text-foreground">
              公开资料
            </h2>
            <p class="mt-1 text-sm leading-6 text-muted-foreground">
              保存后会同步显示在你的个人主页和社区内容中
            </p>
          </div>
        </div>
        <Badge variant="secondary" class="shrink-0 text-primary">
          编辑中
        </Badge>
      </header>

      <div class="grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside class="ylf-profile-editor__avatar ylf-profile-editor__divider flex flex-col items-center border-b px-6 py-8 text-center lg:border-r lg:border-b-0">
          <div class="relative">
            <MemberAvatar
              :user-id="user?.id"
              :src="form.avatar || undefined"
              :alt="accountName"
              size="3xl"
              ring-class="ring-(color:--ylf-surface)"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              :aria-label="avatarActionLabel"
              :title="avatarActionLabel"
              class="absolute inset-0 size-full rounded-full"
              :disabled="uploading"
              @click="triggerAvatarUpload"
            >
              <span class="absolute -right-1 -bottom-1 flex size-9 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm">
                <CameraIcon v-if="!uploading" />
                <span v-else class="text-[10px] font-semibold tabular-nums">{{ uploadProgress }}%</span>
              </span>
            </Button>
            <input
              ref="avatarInput"
              type="file"
              :accept="AVATAR_ACCEPT"
              class="hidden"
              @change="handleAvatarChange"
            >
          </div>

          <Button
            variant="outline"
            type="button"
            class="mt-5"
            :disabled="uploading"
            @click="triggerAvatarUpload"
          >
            <Spinner v-if="uploading" data-icon="inline-start" />
            <ImageUpIcon v-else data-icon="inline-start" />
            {{ uploading ? `上传中 ${uploadProgress}%` : avatarActionLabel }}
          </Button>
          <p class="mt-3 text-xs leading-5 text-muted-foreground">
            JPG、PNG、GIF 或 WebP<br>
            图片大小不超过 10MB
          </p>
        </aside>

        <div class="min-w-0 px-5 py-6 sm:px-7 sm:py-8">
          <FieldGroup class="gap-7">
            <Field :data-invalid="!!nicknameError">
              <FieldLabel for="profile-nickname">
                昵称
              </FieldLabel>
              <FieldDescription>
                这是其他人最先看到的名字
              </FieldDescription>
              <InputGroup :data-invalid="!!nicknameError">
                <InputGroupInput
                  id="profile-nickname"
                  v-model="form.nickname"
                  name="nickname"
                  placeholder="输入您的昵称"
                  autocomplete="nickname"
                  :minlength="NICKNAME_MIN_LENGTH"
                  :maxlength="NICKNAME_MAX_LENGTH"
                  :aria-invalid="!!nicknameError"
                />
                <InputGroupAddon>
                  <UserRoundIcon />
                </InputGroupAddon>
              </InputGroup>
              <FieldError v-if="nicknameError">
                {{ nicknameError }}
              </FieldError>
            </Field>

            <Field>
              <div class="flex items-start justify-between gap-4">
                <div>
                  <FieldLabel for="profile-description">
                    个人介绍
                  </FieldLabel>
                  <FieldDescription>
                    简单介绍一下自己，也可以留空
                  </FieldDescription>
                </div>
                <span class="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {{ form.description.length }}/{{ DESCRIPTION_MAX_LENGTH }}
                </span>
              </div>
              <Textarea
                id="profile-description"
                v-model="form.description"
                name="description"
                placeholder="分享你的兴趣、正在做的事……"
                :maxlength="DESCRIPTION_MAX_LENGTH"
                :rows="4"
                class="resize-none"
              />
            </Field>

            <FieldSet aria-labelledby="profile-gender-label">
              <FieldLegend id="profile-gender-label" variant="label">
                性别
              </FieldLegend>
              <FieldDescription>
                选择是否在公开资料中展示
              </FieldDescription>
              <ToggleGroup
                v-model="genderSelection"
                type="single"
                variant="outline"
                size="lg"
                :spacing="2"
                class="grid w-full grid-cols-3"
                aria-label="性别"
              >
                <ToggleGroupItem
                  v-for="opt in genderOptions"
                  :key="opt.value"
                  :value="opt.value"
                  :aria-label="`性别：${opt.label}`"
                  class="w-full"
                >
                  <component :is="opt.icon" data-icon="inline-start" />
                  {{ opt.label }}
                </ToggleGroupItem>
              </ToggleGroup>
            </FieldSet>

            <Field>
              <FieldLabel id="profile-username-label">
                用户名
              </FieldLabel>
              <FieldDescription>
                {{ profileLoadFailed ? '当前未能读取用户名状态，请重新获取后再确认，暂不可修改' : hasTemporaryUsername ? '当前为系统生成，可自行修改一次' : '用于个人主页地址，确认后不可修改' }}
              </FieldDescription>
              <SettingsUsernameIdentityRow
                :login="user?.login"
                variant="card"
                :disabled="syncRestricted"
                :unavailable="profileLoadFailed"
                :retrying="authLoading"
                @customize="openUsernameModal"
                @retry="retryProfileLoad"
              />
            </Field>

            <SettingsProfileSecurityLink />
          </FieldGroup>
        </div>
      </div>

      <footer class="ylf-profile-editor__divider flex flex-col-reverse gap-3 border-t bg-muted/35 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <p class="hidden text-xs text-muted-foreground sm:block">
          只有点击保存后，修改才会生效
        </p>
        <div class="grid grid-cols-2 gap-3 sm:flex">
          <Button
            variant="ghost"
            size="lg"
            type="button"
            class="sm:min-w-24"
            @click="cancelEdit"
          >
            取消
          </Button>
          <Button
            size="lg"
            type="submit"
            class="sm:min-w-30"
            :disabled="!hasChanges || !!nicknameError || uploading || saving"
          >
            <Spinner v-if="saving" data-icon="inline-start" />
            <CheckIcon v-else data-icon="inline-start" />
            {{ saving ? '保存中' : '保存修改' }}
          </Button>
        </div>
      </footer>
    </form>

    <section v-else class="ylf-profile-editor overflow-hidden rounded-[var(--ylf-radius-lg)]">
      <header class="ylf-profile-editor__divider flex items-start justify-between gap-4 border-b px-5 py-5 sm:px-7 sm:py-6">
        <div>
          <h2 class="font-heading text-lg font-semibold text-foreground">
            个人资料
          </h2>
          <p class="mt-1 text-sm leading-6 text-muted-foreground">
            管理你在云乐坊公开展示的信息
          </p>
        </div>
        <Button as-child variant="secondary" size="sm" class="shrink-0 text-primary">
          <NuxtLink to="/settings?edit=profile">
            <PencilIcon data-icon="inline-start" />
            编辑
          </NuxtLink>
        </Button>
      </header>

      <div class="px-5 py-6 sm:px-7">
        <!-- 名片预览：别人在你的公开主页上看到的样子 -->
        <div class="profile-card-preview">
          <span class="profile-card-preview__sky" aria-hidden="true" />
          <YlfCuteCloud shape="round" face mood="happy" class="profile-card-preview__cloud" />
          <div class="relative flex items-center gap-4">
            <MemberAvatar
              :user-id="user?.id"
              :src="user?.avatar || undefined"
              :alt="accountName"
              size="3xl"
              ring-class="ring-(color:--ylf-surface)"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate font-heading text-lg font-semibold text-foreground">
                {{ accountName }}
              </p>
              <div v-if="user?.login || (canChangeUsername && !syncRestricted)" class="mt-0.5 flex flex-wrap items-center gap-2">
                <p v-if="user?.login" class="truncate font-mono text-sm text-muted-foreground">
                  @{{ user.login }}
                </p>
                <button
                  v-if="canChangeUsername && !syncRestricted"
                  type="button"
                  class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary transition hover:bg-primary/15"
                  @click="openUsernameModal"
                >
                  <AtSignIcon class="size-3" aria-hidden="true" />
                  自定义 ID
                </button>
              </div>
              <NuxtLink
                v-if="publicProfilePath"
                :to="publicProfilePath"
                class="profile-card-preview__link mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary"
              >
                <EyeIcon class="size-3.5" aria-hidden="true" />
                以访客身份查看主页
                <ArrowRightIcon class="profile-card-preview__arrow size-3.5" aria-hidden="true" />
              </NuxtLink>
            </div>
          </div>
        </div>

        <dl class="mt-7">
          <div class="grid gap-1 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
            <dt class="text-sm text-muted-foreground">
              个人介绍
            </dt>
            <dd class="text-sm leading-6 text-foreground whitespace-pre-wrap">
              {{ user?.description || '尚未填写' }}
            </dd>
          </div>
          <Separator />
          <div class="grid gap-1 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-4">
            <dt class="text-sm text-muted-foreground">
              性别
            </dt>
            <dd class="text-sm text-foreground">
              {{ genderLabel }}
            </dd>
          </div>
          <Separator />
          <div class="grid gap-2 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-4">
            <dt class="text-sm text-muted-foreground">
              用户名
            </dt>
            <dd class="flex min-w-0 items-center">
              <SettingsUsernameIdentityRow
                :login="user?.login"
                variant="inline"
                :show-copy="true"
                :disabled="syncRestricted"
                :unavailable="profileLoadFailed"
                :retrying="authLoading"
                @customize="openUsernameModal"
                @retry="retryProfileLoad"
              />
            </dd>
          </div>
        </dl>

        <SettingsProfileSecurityLink accented class="mt-5" />
      </div>
    </section>

    <SettingsUsernameDialog
      v-model:open="showUsernameModal"
      :current-login="user?.login"
      :user-id="user?.id"
      :disabled="syncRestricted || profileLoadFailed"
    />

    <!-- 头像裁剪弹窗 -->
    <AvatarCropper
      v-model:open="showCropper"
      :file="cropFile"
      :max-size="512"
      :quality="0.85"
      @confirm="handleCropConfirm"
      @cancel="cropFile = null"
    />
  </div>
</template>

<style scoped>
.ylf-profile-editor {
  background: var(--card);
  color: var(--card-foreground);
  border: 1px solid var(--border);
  box-shadow: none;
}

.ylf-profile-editor__divider {
  border-color: var(--ylf-border-subtle);
}

.ylf-profile-editor__avatar {
  background: var(--ylf-c-bg-soft);
}

.profile-card-preview {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--primary) 16%, var(--border));
  border-radius: var(--ylf-radius-lg);
  padding: 1.25rem;
  background-image: var(--ylf-liquid-card-sheen);
  box-shadow: var(--ylf-liquid-card-rim);
}

.profile-card-preview__sky {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: var(--ylf-accent-blue-soft);
}

.profile-card-preview__cloud {
  position: absolute;
  z-index: -1;
  top: -0.5rem;
  right: -0.75rem;
  width: 6.5rem;
  opacity: 0.95;
}

.profile-card-preview__arrow {
  transition: translate var(--ylf-duration-slow) var(--ylf-ease-spring);
}

.profile-card-preview__link:hover .profile-card-preview__arrow {
  translate: 3px 0;
}

@media (prefers-reduced-motion: reduce) {
  .ylf-profile-editor * {
    scroll-behavior: auto;
    transition-duration: 0.01ms !important;
  }
}
</style>
