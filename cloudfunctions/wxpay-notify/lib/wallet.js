/**
 * 云币钱包账本（依赖注入式纯函数，便于单元测试）。
 *
 * 跨应用共享余额：一个用户一条 user_wallet 记录（与 appId 无关），
 * 每笔流水写入 coin_transactions 并携带 appId，便于分应用对账。
 *
 * 余额与对应流水必须在同一 CloudBase 事务内提交，避免并发重试时只改余额、
 * 流水因唯一索引失败而产生资损。有业务引用时，流水使用稳定文档 ID，
 * 事务冲突重试后可在事务内直接判定幂等。
 *
 * SYNCED FILE: 修改此文件后，请执行 `pnpm sync:wxpay-lib`。
 */

'use strict'

const crypto = require('node:crypto')

const WALLET_COLLECTION = 'user_wallet'
const COIN_TX_COLLECTION = 'coin_transactions'
const COIN_RESERVATIONS_COLLECTION = 'coin_reservations'

/** 兼容旧模块导出；实际事务冲突由 CloudBase SDK 自动重试。 */
const WALLET_MAX_RETRY = 5

function stableDocId(namespace, ...parts) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([namespace, ...parts]))
    .digest('hex')
    .slice(0, 24)
}

function randomDocId() {
  return crypto.randomBytes(12).toString('hex')
}

function walletDocId(userId, wallet) {
  return wallet && typeof wallet._id === 'string' && wallet._id
    ? wallet._id
    : stableDocId('user_wallet', userId)
}

function coinTxDocId({ userId, type, refId }) {
  return refId
    ? stableDocId('coin_transaction', userId, type, refId)
    : randomDocId()
}

function coinReservationDocId(userId, reservationId) {
  return stableDocId('coin_reservation', userId, reservationId)
}

function transactionDoc(result) {
  if (!result)
    return null
  if (Array.isArray(result.data))
    return result.data[0] || null
  return result.data && typeof result.data === 'object' ? result.data : null
}

function assertDatabaseResult(result) {
  if (!result || !result.code)
    return
  const error = new Error(typeof result.message === 'string' ? result.message : 'database transaction failed')
  error.code = typeof result.code === 'string' ? result.code : 'DATABASE_ERROR'
  throw error
}

async function readTransactionDoc(ref) {
  const result = await ref.get()
  assertDatabaseResult(result)
  return transactionDoc(result)
}

async function setTransactionDoc(ref, data) {
  const { _id: _documentId, ...writable } = data
  const result = await ref.set(writable)
  assertDatabaseResult(result)
}

async function updateTransactionDoc(ref, data) {
  const result = await ref.update(data)
  assertDatabaseResult(result)
  const updated = result?.updated ?? result?.modifiedCount
  if (updated !== undefined && Number(updated) <= 0)
    throw new Error('云币钱包事务更新未生效')
}

function walletBalance(wallet) {
  if (!wallet)
    return 0
  if (!Number.isInteger(wallet.balance) || wallet.balance < 0)
    throw new Error('云币钱包余额数据异常')
  return wallet.balance
}

function walletVersion(wallet) {
  return Number.isInteger(wallet && wallet.version) && wallet.version >= 0 ? wallet.version : 0
}

function walletReserved(wallet) {
  if (!wallet || wallet.reserved === undefined)
    return 0
  if (!Number.isInteger(wallet.reserved) || wallet.reserved < 0)
    throw new Error('云币钱包预留余额数据异常')
  return wallet.reserved
}

function assertWalletOwner(wallet, userId) {
  if (wallet && wallet.userId !== userId)
    throw new Error('云币钱包文档归属异常')
}

function assertCoinTxMatch(transaction, { userId, type, refId }) {
  if (
    transaction
    && (
      transaction.userId !== userId
      || transaction.type !== type
      || transaction.refId !== refId
    )
  ) {
    throw new Error('云币流水幂等键冲突')
  }
}

function assertCoinReservationMatch(reservation, { userId, appId, reservationId, amount }) {
  if (!reservation)
    return
  if (
    reservation.userId !== userId
    || reservation.appId !== appId
    || reservation.reservationId !== reservationId
    || (amount !== undefined && reservation.amount !== amount)
  ) {
    throw new Error('云币预留幂等键冲突')
  }
}

function assertReservationIdentity({ userId, appId, reservationId }) {
  if (!userId)
    throw new Error('coinReservation: 缺少 userId')
  if (typeof appId !== 'string' || !appId.trim())
    throw new Error('coinReservation: 缺少 appId')
  if (typeof reservationId !== 'string' || !reservationId.trim())
    throw new Error('coinReservation: 缺少 reservationId')
}

function reservationOutcome(wallet, reservation, deduped) {
  return {
    balance: walletBalance(wallet),
    reserved: walletReserved(wallet),
    reservation,
    deduped,
  }
}

function coinTxData({ userId, appId, type, amount, balanceAfter, refId, meta, now }) {
  return {
    userId,
    appId: appId || '',
    type,
    amount,
    balanceAfter,
    refId: refId || '',
    meta: meta || {},
    createdAt: now,
  }
}

/**
 * 读取用户钱包（不存在返回 null）
 *
 * @param {object} db
 * @param {string} userId
 * @returns {Promise<object|null>}
 */
async function getWallet(db, userId) {
  const { data } = await db
    .collection(WALLET_COLLECTION)
    .where({ userId })
    .limit(1)
    .get()
  return Array.isArray(data) && data.length > 0 ? data[0] : null
}

/**
 * 读取用户云币余额（无钱包视为 0）
 *
 * @param {object} db
 * @param {string} userId
 * @returns {Promise<number>}
 */
async function getBalance(db, userId) {
  const wallet = await getWallet(db, userId)
  return wallet ? wallet.balance : 0
}

/**
 * 按 (userId, refId, type) 查重，用于幂等：同一业务引用只入/扣一次。
 *
 * @param {object} db
 * @param {object} q
 * @param {string} q.userId
 * @param {string} q.refId
 * @param {string} q.type
 * @returns {Promise<object|null>}
 */
async function findTxByRef(db, { userId, refId, type }) {
  if (!refId)
    return null
  const { data } = await db
    .collection(COIN_TX_COLLECTION)
    .where({ userId, refId, type })
    .limit(1)
    .get()
  return Array.isArray(data) && data.length > 0 ? data[0] : null
}

/** Post prechecked credits to one wallet within the caller's transaction. */
async function writeCoinCredits(walletRef, wallet, userId, entries, now) {
  assertWalletOwner(wallet, userId)
  let balance = walletBalance(wallet)
  const rows = entries.map(({ ref, amount, ...fields }) => {
    if (!Number.isSafeInteger(amount) || amount <= 0)
      throw new Error('云币入账金额必须为正整数')
    balance += amount
    if (!Number.isSafeInteger(balance))
      throw new Error('云币入账余额超过安全范围')
    return { ref, data: coinTxData({ ...fields, userId, amount, balanceAfter: balance, now }) }
  })
  if (!rows.length)
    throw new Error('云币入账缺少流水')
  const version = walletVersion(wallet) + rows.length
  if (!Number.isSafeInteger(version))
    throw new Error('云币钱包版本超过安全范围')
  const change = { balance, version, updatedAt: now }
  if (wallet)
    await updateTransactionDoc(walletRef, change)
  else
    await setTransactionDoc(walletRef, { ...change, userId, reserved: 0, createdAt: now })
  for (const { ref, data } of rows)
    await setTransactionDoc(ref, data)
  return balance
}

/**
 * 云币入账（充值 / 退款补偿 / 活动赠送）。
 *
 * 幂等：传入 refId 时，若已存在同 (userId, refId, type) 流水则直接返回，不重复入账。
 * 充值场景下，上游 markOrderPaid 的条件更新已保证单订单只入账一次，refId 去重是二次保险。
 *
 * @param {object} db
 * @param {object} input
 * @param {string} input.userId
 * @param {string} input.appId
 * @param {number} input.amount 正整数云币数
 * @param {string} [input.type] 'recharge' | 'refund' | 'gift'，默认 'recharge'
 * @param {string} [input.refId] 业务引用（充值=outTradeNo），用于幂等
 * @param {object} [input.meta]
 * @param {number} input.now
 * @returns {Promise<{ balance: number, deduped?: boolean }>}
 */
async function creditCoin(db, { userId, appId, amount, type = 'recharge', refId, meta, now }) {
  if (!userId)
    throw new Error('creditCoin: 缺少 userId')
  if (!Number.isInteger(amount) || amount <= 0)
    throw new Error(`creditCoin: amount 必须为正整数，收到 ${amount}`)

  const dup = await findTxByRef(db, { userId, refId, type })
  if (dup)
    return { balance: dup.balanceAfter, deduped: true }

  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const transactionId = coinTxDocId({ userId, type, refId })
  let outcome

  try {
    await db.runTransaction(async (transaction) => {
      const txRef = transaction.collection(COIN_TX_COLLECTION).doc(transactionId)
      if (refId) {
        const existing = await readTransactionDoc(txRef)
        assertCoinTxMatch(existing, { userId, type, refId })
        if (existing) {
          outcome = { balance: existing.balanceAfter, deduped: true }
          return outcome
        }
      }

      const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
      const current = await readTransactionDoc(walletRef)
      const balance = await writeCoinCredits(walletRef, current, userId, [
        { ref: txRef, appId, type, amount, refId, meta },
      ], now)
      outcome = { balance }
      return outcome
    })
  }
  catch (error) {
    const duplicate = refId ? await findTxByRef(db, { userId, refId, type }) : null
    if (duplicate)
      return { balance: duplicate.balanceAfter, deduped: true }
    throw error
  }

  return outcome
}

/**
 * 为 IAP 外层事务定位历史钱包 / 流水。只查询文档 ID，不据事务外快照发放。
 * creditCoinInTransaction 必须在同一个外层事务内重新读取这些文档。
 */
async function prepareCoinCredit(db, { userId, refId, type = 'recharge' }) {
  async function findOne(collection, query) {
    const result = await db.collection(collection).where(query).limit(2).get()
    assertDatabaseResult(result)
    const matches = Array.isArray(result?.data) ? result.data : []
    if (matches.length > 1)
      throw new Error('IAP 云币文档重复，需人工核对')
    return matches[0] || null
  }
  const knownWallet = await findOne(WALLET_COLLECTION, { userId })
  const knownTx = await findOne(COIN_TX_COLLECTION, { userId, refId, type })
  return {
    walletId: walletDocId(userId, knownWallet),
    transactionId: coinTxDocId({ userId, type, refId }),
    legacyTransactionId: knownTx?._id || null,
  }
}

/** 与调用方的订单凭据同事务提交；不启动嵌套事务，也不吞掉数据库错误。 */
async function creditCoinInTransaction(transaction, input, prepared) {
  const { userId, appId, amount, type = 'recharge', refId, meta, now } = input
  if (!userId || !refId || !Number.isInteger(amount) || amount <= 0)
    throw new Error('IAP 云币发放参数非法')
  const txRef = transaction.collection(COIN_TX_COLLECTION).doc(prepared.transactionId)
  const existing = await readTransactionDoc(txRef)
  const legacy = prepared.legacyTransactionId && prepared.legacyTransactionId !== prepared.transactionId
    ? await readTransactionDoc(transaction.collection(COIN_TX_COLLECTION).doc(prepared.legacyTransactionId))
    : null
  if (prepared.legacyTransactionId && !existing && !legacy)
    throw new Error('IAP 历史云币流水发生变化，需重新核对')
  if (existing && legacy)
    throw new Error('IAP 云币流水存在重复记录，需人工核对')
  const previous = existing || legacy
  assertCoinTxMatch(previous, { userId, type, refId })
  if (previous) {
    if (previous.amount !== amount || previous.appId !== appId)
      throw new Error('IAP 云币流水与订单不一致')
    return { balance: previous.balanceAfter, deduped: true }
  }
  const walletRef = transaction.collection(WALLET_COLLECTION).doc(prepared.walletId)
  const current = await readTransactionDoc(walletRef)
  assertWalletOwner(current, userId)
  const balance = walletBalance(current) + amount
  if (!Number.isSafeInteger(balance))
    throw new Error('IAP 云币余额超出安全范围')
  if (current) {
    await updateTransactionDoc(walletRef, {
      balance,
      version: walletVersion(current) + 1,
      updatedAt: now,
    })
  }
  else {
    await setTransactionDoc(walletRef, {
      userId,
      balance,
      reserved: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
  }
  await setTransactionDoc(txRef, coinTxData({
    userId,
    appId,
    type,
    amount,
    balanceAfter: balance,
    refId,
    meta,
    now,
  }))
  return { balance }
}

/**
 * 云币扣减（按次/按量消费）。
 *
 * 幂等：传入 bizId 时，重复调用只扣一次（按 (userId, bizId, 'consume') 查重）。
 * 余额不足直接抛错，不产生流水。
 *
 * @param {object} db
 * @param {object} input
 * @param {string} input.userId
 * @param {string} input.appId
 * @param {number} input.amount 正整数云币数
 * @param {string} [input.bizId] 业务幂等键
 * @param {object} [input.meta]
 * @param {number} input.now
 * @returns {Promise<{ balance: number, deduped?: boolean }>}
 * @throws 余额不足 / 并发冲突
 */
async function deductCoin(db, { userId, appId, amount, bizId, meta, now }) {
  if (!userId)
    throw new Error('deductCoin: 缺少 userId')
  if (!Number.isInteger(amount) || amount <= 0)
    throw new Error(`deductCoin: amount 必须为正整数，收到 ${amount}`)

  if (bizId) {
    const dup = await findTxByRef(db, { userId, refId: bizId, type: 'consume' })
    if (dup)
      return { balance: dup.balanceAfter, deduped: true }
  }

  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const transactionId = coinTxDocId({ userId, type: 'consume', refId: bizId })
  let outcome

  try {
    await db.runTransaction(async (transaction) => {
      const txRef = transaction.collection(COIN_TX_COLLECTION).doc(transactionId)
      if (bizId) {
        const existing = await readTransactionDoc(txRef)
        assertCoinTxMatch(existing, { userId, type: 'consume', refId: bizId })
        if (existing) {
          outcome = { balance: existing.balanceAfter, deduped: true }
          return outcome
        }
      }

      const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
      const current = await readTransactionDoc(walletRef)
      assertWalletOwner(current, userId)
      const currentBalance = walletBalance(current)
      if (!current || currentBalance < amount)
        throw new Error('云币余额不足')

      const newBalance = currentBalance - amount
      await updateTransactionDoc(walletRef, {
        balance: newBalance,
        version: walletVersion(current) + 1,
        updatedAt: now,
      })
      await setTransactionDoc(txRef, coinTxData({
        userId,
        appId,
        type: 'consume',
        amount: -amount,
        balanceAfter: newBalance,
        refId: bizId,
        meta,
        now,
      }))
      outcome = { balance: newBalance }
      return outcome
    })
  }
  catch (error) {
    const duplicate = bizId
      ? await findTxByRef(db, { userId, refId: bizId, type: 'consume' })
      : null
    if (duplicate)
      return { balance: duplicate.balanceAfter, deduped: true }
    throw error
  }

  return outcome
}

/**
 * 预留云币。预留时从可用余额移入 reserved，模型成功后再提交消费流水；
 * 失败或过期则释放回可用余额。reservationId 是跨重试幂等键。
 */
async function reserveCoin(db, { userId, appId, amount, reservationId, expiresAt, meta, now }) {
  assertReservationIdentity({ userId, appId, reservationId })
  if (!Number.isInteger(amount) || amount <= 0)
    throw new Error(`reserveCoin: amount 必须为正整数，收到 ${amount}`)
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(expiresAt) || expiresAt <= now)
    throw new Error('reserveCoin: expiresAt 必须晚于 now')

  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const reservationDocId = coinReservationDocId(userId, reservationId)
  let outcome

  await db.runTransaction(async (transaction) => {
    const reservationRef = transaction.collection(COIN_RESERVATIONS_COLLECTION).doc(reservationDocId)
    const existing = await readTransactionDoc(reservationRef)
    assertCoinReservationMatch(existing, { userId, appId, reservationId, amount })

    const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
    const wallet = await readTransactionDoc(walletRef)
    assertWalletOwner(wallet, userId)
    if (existing) {
      outcome = reservationOutcome(wallet, existing, true)
      return outcome
    }

    const currentBalance = walletBalance(wallet)
    if (!wallet || currentBalance < amount)
      throw new Error('云币余额不足')

    const reservation = {
      userId,
      appId,
      reservationId,
      amount,
      status: 'active',
      expiresAt,
      meta: meta || {},
      createdAt: now,
      updatedAt: now,
    }
    const nextWallet = {
      ...wallet,
      balance: currentBalance - amount,
      reserved: walletReserved(wallet) + amount,
      version: walletVersion(wallet) + 1,
      updatedAt: now,
    }
    await updateTransactionDoc(walletRef, {
      balance: nextWallet.balance,
      reserved: nextWallet.reserved,
      version: nextWallet.version,
      updatedAt: now,
    })
    await setTransactionDoc(reservationRef, reservation)
    outcome = reservationOutcome(nextWallet, reservation, false)
    return outcome
  })

  return outcome
}

/** 提交已预留的云币，并写入唯一 consume 流水。 */
async function commitCoinReservation(db, { userId, appId, reservationId, now }) {
  assertReservationIdentity({ userId, appId, reservationId })
  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const reservationDocId = coinReservationDocId(userId, reservationId)
  const transactionId = coinTxDocId({ userId, type: 'consume', refId: reservationId })
  let outcome

  await db.runTransaction(async (transaction) => {
    const reservationRef = transaction.collection(COIN_RESERVATIONS_COLLECTION).doc(reservationDocId)
    const reservation = await readTransactionDoc(reservationRef)
    assertCoinReservationMatch(reservation, { userId, appId, reservationId })
    if (!reservation)
      throw new Error('云币预留不存在')

    const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
    const wallet = await readTransactionDoc(walletRef)
    assertWalletOwner(wallet, userId)
    if (reservation.status === 'committed') {
      outcome = reservationOutcome(wallet, reservation, true)
      return outcome
    }
    if (reservation.status !== 'active')
      throw new Error('云币预留已释放，无法提交')

    const reserved = walletReserved(wallet)
    if (!wallet || reserved < reservation.amount)
      throw new Error('云币钱包预留余额不足')

    const txRef = transaction.collection(COIN_TX_COLLECTION).doc(transactionId)
    const existingTransaction = await readTransactionDoc(txRef)
    assertCoinTxMatch(existingTransaction, { userId, type: 'consume', refId: reservationId })
    if (existingTransaction)
      throw new Error('云币消费流水与活动预留冲突')

    const committed = {
      ...reservation,
      status: 'committed',
      committedAt: now,
      updatedAt: now,
    }
    const nextWallet = {
      ...wallet,
      reserved: reserved - reservation.amount,
      version: walletVersion(wallet) + 1,
      updatedAt: now,
    }
    await updateTransactionDoc(walletRef, {
      reserved: nextWallet.reserved,
      version: nextWallet.version,
      updatedAt: now,
    })
    await setTransactionDoc(txRef, coinTxData({
      userId,
      appId,
      type: 'consume',
      amount: -reservation.amount,
      balanceAfter: walletBalance(wallet),
      refId: reservationId,
      meta: reservation.meta,
      now,
    }))
    await setTransactionDoc(reservationRef, committed)
    outcome = reservationOutcome(nextWallet, committed, false)
    return outcome
  })

  return outcome
}

/** 释放活动预留，不写消费流水。 */
async function releaseCoinReservation(db, { userId, appId, reservationId, reason, now }) {
  assertReservationIdentity({ userId, appId, reservationId })
  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const reservationDocId = coinReservationDocId(userId, reservationId)
  let outcome

  await db.runTransaction(async (transaction) => {
    const reservationRef = transaction.collection(COIN_RESERVATIONS_COLLECTION).doc(reservationDocId)
    const reservation = await readTransactionDoc(reservationRef)
    assertCoinReservationMatch(reservation, { userId, appId, reservationId })
    if (!reservation)
      throw new Error('云币预留不存在')

    const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
    const wallet = await readTransactionDoc(walletRef)
    assertWalletOwner(wallet, userId)
    if (reservation.status === 'released') {
      outcome = reservationOutcome(wallet, reservation, true)
      return outcome
    }
    if (reservation.status !== 'active')
      throw new Error('云币预留已提交，无法释放')

    const reserved = walletReserved(wallet)
    if (!wallet || reserved < reservation.amount)
      throw new Error('云币钱包预留余额不足')

    const released = {
      ...reservation,
      status: 'released',
      releaseReason: typeof reason === 'string' ? reason : '',
      releasedAt: now,
      updatedAt: now,
    }
    const nextWallet = {
      ...wallet,
      balance: walletBalance(wallet) + reservation.amount,
      reserved: reserved - reservation.amount,
      version: walletVersion(wallet) + 1,
      updatedAt: now,
    }
    await updateTransactionDoc(walletRef, {
      balance: nextWallet.balance,
      reserved: nextWallet.reserved,
      version: nextWallet.version,
      updatedAt: now,
    })
    await setTransactionDoc(reservationRef, released)
    outcome = reservationOutcome(nextWallet, released, false)
    return outcome
  })

  return outcome
}

/** 有界扫描并释放过期活动预留，供 Sweeper 调用。 */
async function releaseExpiredCoinReservations(db, { now, limit = 50 }) {
  if (!Number.isSafeInteger(now))
    throw new Error('releaseExpiredCoinReservations: now 无效')
  const boundedLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : 50
  const { data } = await db
    .collection(COIN_RESERVATIONS_COLLECTION)
    .where({ status: 'active', expiresAt: db.command.lte(now) })
    .limit(boundedLimit)
    .get()
  const reservations = Array.isArray(data) ? data : []
  let released = 0
  let failed = 0

  for (const reservation of reservations) {
    try {
      await releaseCoinReservation(db, {
        userId: reservation.userId,
        appId: reservation.appId,
        reservationId: reservation.reservationId,
        reason: 'reservation_expired',
        now,
      })
      released += 1
    }
    catch {
      failed += 1
    }
  }
  return { scanned: reservations.length, released, failed }
}

/**
 * 云币追回（支付渠道退款后收回已入账的云币）。
 *
 * 与 deductCoin 的区别：余额不足不抛错，扣到零封顶（差额即平台资损，由调用方记日志）。
 * 幂等：按 (userId, refId, 'refund') 查重；**即使追回 0 也写占位流水**——
 * 否则通知重试间隙用户再充值会被误扣。
 *
 * @param {object} db
 * @param {object} input
 * @param {string} input.userId
 * @param {string} input.appId
 * @param {number} input.amount 应追回的正整数云币数
 * @param {string} input.refId 业务引用（退款=订单 outTradeNo），幂等必需
 * @param {object} [input.meta]
 * @param {number} input.now
 * @returns {Promise<{ balance: number, clawed: number, deduped?: boolean }>}
 */
async function clawbackCoin(db, { userId, appId, amount, refId, meta, now }) {
  if (!userId)
    throw new Error('clawbackCoin: 缺少 userId')
  if (!Number.isInteger(amount) || amount <= 0)
    throw new Error(`clawbackCoin: amount 必须为正整数，收到 ${amount}`)
  if (!refId)
    throw new Error('clawbackCoin: 缺少 refId（幂等必需）')

  const dup = await findTxByRef(db, { userId, refId, type: 'refund' })
  if (dup)
    return { balance: dup.balanceAfter, clawed: Math.abs(dup.amount), deduped: true }

  const knownWallet = await getWallet(db, userId)
  const walletId = walletDocId(userId, knownWallet)
  const transactionId = coinTxDocId({ userId, type: 'refund', refId })
  let outcome

  try {
    await db.runTransaction(async (transaction) => {
      const txRef = transaction.collection(COIN_TX_COLLECTION).doc(transactionId)
      const existing = await readTransactionDoc(txRef)
      assertCoinTxMatch(existing, { userId, type: 'refund', refId })
      if (existing) {
        outcome = {
          balance: existing.balanceAfter,
          clawed: Math.abs(existing.amount),
          deduped: true,
        }
        return outcome
      }

      const walletRef = transaction.collection(WALLET_COLLECTION).doc(walletId)
      const current = await readTransactionDoc(walletRef)
      assertWalletOwner(current, userId)
      const currentBalance = walletBalance(current)
      const clawed = Math.min(currentBalance, amount)
      const newBalance = currentBalance - clawed

      if (current) {
        await updateTransactionDoc(walletRef, {
          balance: newBalance,
          version: walletVersion(current) + 1,
          updatedAt: now,
        })
      }
      await setTransactionDoc(txRef, coinTxData({
        userId,
        appId,
        type: 'refund',
        amount: clawed === 0 ? 0 : -clawed,
        balanceAfter: newBalance,
        refId,
        meta: { ...meta, requested: amount, clawed },
        now,
      }))
      outcome = { balance: newBalance, clawed }
      return outcome
    })
  }
  catch (error) {
    const duplicate = await findTxByRef(db, { userId, refId, type: 'refund' })
    if (duplicate) {
      return {
        balance: duplicate.balanceAfter,
        clawed: Math.abs(duplicate.amount),
        deduped: true,
      }
    }
    throw error
  }

  return outcome
}

module.exports = {
  WALLET_COLLECTION,
  COIN_TX_COLLECTION,
  COIN_RESERVATIONS_COLLECTION,
  WALLET_MAX_RETRY,
  assertCoinTxMatch,
  assertWalletOwner,
  coinTxDocId,
  setTransactionDoc,
  stableDocId,
  walletBalance,
  walletDocId,
  writeCoinCredits,
  getWallet,
  getBalance,
  findTxByRef,
  creditCoin,
  prepareCoinCredit,
  creditCoinInTransaction,
  deductCoin,
  reserveCoin,
  commitCoinReservation,
  releaseCoinReservation,
  releaseExpiredCoinReservations,
  clawbackCoin,
}
