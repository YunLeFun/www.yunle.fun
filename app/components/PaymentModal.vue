<script setup lang="ts">
import type { PaymentPhase } from '~/types/payment'
import { detectPayType, formatPrice } from '~/composables/usePaymentFlow'

const props = defineProps<{
  open: boolean
  planName: string
  price: number
  billingCycle: string
  phase: PaymentPhase
  loading: boolean
  errorMessage: string
  codeUrl?: string
  planId?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'confirm': []
  'close': []
  'switchCycle': [cycle: 'month' | 'year']
}>()

// 当前是否为年付
const isYearly = computed(() => props.billingCycle === 'year')

const payType = computed(() => detectPayType())

const priceFormatted = computed(() => formatPrice(props.price))
const cycleLabel = computed(() => props.billingCycle === 'year' ? '年付' : '月付')
const { fromApps, returnToApp } = useAppsReturn()

function handleClose() {
  if (props.loading)
    return
  emit('update:open', false)
  emit('close')
}
</script>

<template>
  <AppModal
    :open="open"
    title="支付"
    :close="!loading"
    :dismissible="!loading"
    @update:open="!$event && handleClose()"
  >
    <template #content>
      <WalletPaymentStage :phase="phase">
        <!-- 确认阶段 -->
        <template v-if="phase === 'confirm'">
          <div class="flex items-center gap-3 pr-9">
            <div class="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10">
              <Icon
                name="i-lucide-credit-card"
                class="w-5 h-5 text-primary"
              />
            </div>
            <h3 class="text-lg font-semibold">
              确认购买
            </h3>
          </div>

          <div class="rounded-xl border border-default p-4 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-muted">套餐</span>
              <span class="font-medium">{{ planName }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">计费方式</span>
              <div class="flex items-center gap-2">
                <button
                  type="button" :disabled="loading"
                  class="font-medium cursor-pointer hover:text-primary transition-colors"
                  :class="{ 'text-primary': !isYearly }"
                  @click="!isYearly || emit('switchCycle', 'month')"
                >
                  月付
                </button>
                <span class="text-muted">/</span>
                <button
                  type="button" :disabled="loading"
                  class="font-medium cursor-pointer hover:text-primary transition-colors"
                  :class="{ 'text-primary': isYearly }"
                  @click="isYearly || emit('switchCycle', 'year')"
                >
                  年付
                </button>
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">有效期</span>
              <span class="text-sm">{{ isYearly ? '按自然年顺延' : '按自然月顺延' }}</span>
            </div>
            <AppSeparator />
            <div class="flex items-center justify-between">
              <span class="text-muted">支付金额</span>
              <span class="text-xl font-bold text-primary">{{ priceFormatted }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">支付方式</span>
              <span class="text-sm">
                <template v-if="payType === 'native'">微信扫码支付</template>
                <template v-else-if="payType === 'jsapi'">微信支付</template>
                <template v-else>微信 H5 支付</template>
              </span>
            </div>
          </div>

          <div class="flex flex-wrap gap-3 justify-end">
            <AppButton
              color="neutral"
              variant="outline"
              :disabled="loading" @click="handleClose"
            >
              取消
            </AppButton>
            <AppButton
              :loading="loading"
              @click="$emit('confirm')"
            >
              确认支付
            </AppButton>
          </div>
        </template>

        <!-- 支付中阶段 -->
        <template v-else-if="phase === 'paying'">
          <!-- Native 扫码 -->
          <template v-if="payType === 'native' && codeUrl">
            <div class="text-center space-y-4">
              <h3 class="text-lg font-semibold">
                微信扫码支付
              </h3>
              <p class="text-sm text-muted">
                请使用微信扫描下方二维码完成支付
              </p>
              <WalletPaymentQr :key="codeUrl" :url="codeUrl" />
              <div class="flex items-center justify-center gap-2 text-sm text-muted">
                <Icon
                  name="i-lucide-loader-2"
                  class="w-4 h-4 motion-safe:animate-spin"
                />
                <span>等待支付结果...</span>
              </div>
              <p class="text-xs text-muted">
                支付金额 <span class="font-semibold text-primary">{{ priceFormatted }}</span>
              </p>
            </div>
          </template>

          <!-- H5 / JSAPI -->
          <template v-else>
            <div class="text-center space-y-4 py-8">
              <Icon
                name="i-lucide-loader-2"
                class="w-12 h-12 mx-auto text-primary motion-safe:animate-spin"
              />
              <h3 class="text-lg font-semibold">
                {{ payType === 'native' ? '正在确认支付结果…' : '正在跳转微信支付…' }}
              </h3>
              <p class="text-sm text-muted">
                请在微信中完成支付操作
              </p>
            </div>
          </template>

          <div class="flex justify-center">
            <AppButton
              color="neutral"
              variant="ghost"
              size="sm"
              :disabled="loading" @click="handleClose"
            >
              取消支付
            </AppButton>
          </div>
        </template>

        <!-- 支付成功 -->
        <template v-else-if="phase === 'success'">
          <div class="text-center space-y-4 py-4">
            <div class="flex items-center justify-center w-16 h-16 mx-auto payment-icon rounded-full bg-success/10 text-success">
              <Icon
                name="i-lucide-check"
                class="w-8 h-8 text-success"
              />
            </div>
            <h3 class="text-lg font-semibold">
              支付成功
            </h3>
            <p class="text-sm text-muted">
              {{ planName }} 套餐（{{ cycleLabel }}）已开通
            </p>
          </div>
          <div class="flex flex-wrap gap-3 justify-center">
            <AppButton v-if="fromApps" color="neutral" variant="outline" @click="returnToApp">
              返回云乐坊
            </AppButton>
            <AppButton :disabled="loading" @click="handleClose">
              完成
            </AppButton>
          </div>
        </template>

        <!-- 支付失败 -->
        <template v-else-if="phase === 'fail'">
          <div class="text-center space-y-4 py-4">
            <div class="flex items-center justify-center w-16 h-16 mx-auto rounded-full bg-error/10">
              <Icon
                name="i-lucide-x"
                class="w-8 h-8 text-error"
              />
            </div>
            <h3 class="text-lg font-semibold">
              支付失败
            </h3>
            <p class="text-sm text-muted">
              {{ errorMessage || '支付过程中出现错误，请稍后重试' }}
            </p>
          </div>
          <div class="flex flex-wrap gap-3 justify-center">
            <AppButton
              color="neutral"
              variant="outline"
              :disabled="loading" @click="handleClose"
            >
              关闭
            </AppButton>
            <AppButton :loading="loading" @click="$emit('confirm')">
              重新支付
            </AppButton>
          </div>
        </template>
      </WalletPaymentStage>
    </template>
  </AppModal>
</template>
