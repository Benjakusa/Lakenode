'use strict';

const crypto = require('crypto');
const { MpesaStk } = require('mpesa-stk');
const { ObjectId } = require('mongodb');
const { encryptField, decryptField } = require('../utils/secret-field');

const clients = new WeakMap();
const ALLOWED_STATUSES = new Set(['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT', 'EXPIRED']);

function configFromEnv() {
  const environment = process.env.MPESA_ENVIRONMENT || 'sandbox';
  if (!['sandbox', 'production'].includes(environment)) {
    throw Object.assign(new Error('MPESA_ENVIRONMENT must be sandbox or production.'), { status: 503 });
  }
  const required = [
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET',
    'MPESA_SHORTCODE',
    'MPESA_PASSKEY',
    'MPESA_CALLBACK_URL',
    'MPESA_CALLBACK_SECRET_TOKEN',
  ];
  const missing = required.filter((key) => !String(process.env[key] || '').trim());
  if (missing.length) {
    throw Object.assign(new Error('M-Pesa is not configured.'), { status: 503 });
  }

  const callbackUrl = new URL(process.env.MPESA_CALLBACK_URL);
  if (callbackUrl.protocol !== 'https:') {
    throw Object.assign(new Error('The Daraja callback URL must use HTTPS.'), { status: 503 });
  }
  callbackUrl.searchParams.set('token', process.env.MPESA_CALLBACK_SECRET_TOKEN);
  return {
    consumerKey: process.env.MPESA_CONSUMER_KEY,
    consumerSecret: process.env.MPESA_CONSUMER_SECRET,
    shortCode: process.env.MPESA_SHORTCODE,
    passKey: process.env.MPESA_PASSKEY,
    callbackUrl: callbackUrl.toString(),
    environment,
    timeoutMs: 15000,
  };
}

function paymentFromDocument(doc) {
  if (!doc) return null;
  const payment = { ...doc };
  delete payment._id;
  if (payment.phoneNumber) payment.phoneNumber = decryptField(payment.phoneNumber);
  return payment;
}

function safeUpdates(updates = {}) {
  const output = {};
  for (const key of [
    'checkoutRequestId',
    'merchantRequestId',
    'status',
    'mpesaReceiptNumber',
    'failureReason',
    'resultCode',
    'completedAt',
    'callbackAmount',
    'callbackResultCode',
    'callbackReceiptNumber',
  ]) {
    if (Object.hasOwn(updates, key)) output[key] = updates[key];
  }
  if (output.status && !ALLOWED_STATUSES.has(output.status)) {
    throw new Error('Unsupported M-Pesa payment status.');
  }
  return output;
}

class MongoPaymentAdapter {
  constructor(db) {
    this.payments = db.collection('mpesa_payments');
    this.context = null;
    this.ready = Promise.all([
      this.payments.createIndex(
        { idempotencyKey: 1 },
        { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
      ),
      this.payments.createIndex(
        { checkoutRequestId: 1 },
        { unique: true, partialFilterExpression: { checkoutRequestId: { $type: 'string' } } }
      ),
      this.payments.createIndex({ status: 1, initiatedAt: 1 }),
    ]);
  }

  setContext(context) {
    this.context = context;
  }

  async createPayment(record, idempotencyKey) {
    await this.ready;
    const metadata = this.context || {};
    this.context = null;
    await this.payments.insertOne({
      ...record,
      _id: record.id,
      phoneNumber: encryptField(record.phoneNumber),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      saleId: metadata.saleId,
      checkoutId: metadata.checkoutId,
      branchId: metadata.branchId,
      licenseId: metadata.licenseId,
      splitIndex: metadata.splitIndex,
      callbackAmount: null,
      callbackResultCode: null,
    });
  }

  async getPayment(id) {
    await this.ready;
    return paymentFromDocument(await this.payments.findOne({ _id: id }));
  }

  async getPaymentByCheckoutId(checkoutRequestId) {
    await this.ready;
    return paymentFromDocument(await this.payments.findOne({ checkoutRequestId }));
  }

  async getPaymentByIdempotencyKey(key) {
    await this.ready;
    return paymentFromDocument(await this.payments.findOne({ idempotencyKey: key }));
  }

  async updatePayment(id, updates) {
    await this.ready;
    const result = await this.payments.updateOne({ _id: id }, { $set: safeUpdates(updates) });
    if (!result.matchedCount) throw new Error('M-Pesa payment record was not found.');
  }

  async settlePayment(id, updates) {
    await this.ready;
    const result = await this.payments.updateOne(
      { _id: id, status: 'PENDING' },
      { $set: safeUpdates(updates) }
    );
    return result.modifiedCount === 1;
  }

  async registerIdempotencyKey(key, paymentId) {
    await this.ready;
    await this.payments.updateOne({ _id: paymentId }, { $set: { idempotencyKey: key } });
  }

  async getPaymentsByStatusAndDateRange(statuses, from, to) {
    await this.ready;
    const docs = await this.payments
      .find({ status: { $in: statuses }, initiatedAt: { $gte: from, $lte: to } })
      .toArray();
    return docs.map(paymentFromDocument);
  }
}

function parameterValue(items, name) {
  return Array.isArray(items) ? items.find((item) => item?.Name === name)?.Value : undefined;
}

function normalizeIp(ip) {
  return String(ip || '').replace(/^::ffff:/, '').split('%')[0];
}

function allowedCallbackIps() {
  return String(process.env.MPESA_ALLOWED_IPS || '196.201.214.200')
    .split(',')
    .map(normalizeIp)
    .filter(Boolean);
}

function callbackIpAllowed(ip) {
  return allowedCallbackIps().includes(normalizeIp(ip));
}

function verifyCallbackToken(candidate) {
  const expected = String(process.env.MPESA_CALLBACK_SECRET_TOKEN || '');
  if (!candidate || !expected) return false;
  const suppliedBytes = Buffer.from(String(candidate));
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length && crypto.timingSafeEqual(suppliedBytes, expectedBytes);
}

function timestampEAT(date = new Date()) {
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${eat.getUTCFullYear()}${pad(eat.getUTCMonth() + 1)}${pad(eat.getUTCDate())}${pad(eat.getUTCHours())}${pad(eat.getUTCMinutes())}${pad(eat.getUTCSeconds())}`;
}

const tokens = new Map();
async function stkQuery(checkoutRequestId, config) {
  const now = Date.now();
  const cached = tokens.get(config.consumerKey);
  let accessToken = cached && cached.expiresAt > now ? cached.value : null;
  const baseUrl = config.environment === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
  if (!accessToken) {
    const auth = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString('base64');
    const tokenResponse = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(15000) }
    );
    if (!tokenResponse.ok) throw new Error('Daraja status verification is unavailable.');
    const tokenBody = await tokenResponse.json();
    if (!tokenBody.access_token) throw new Error('Daraja did not return an access token.');
    accessToken = tokenBody.access_token;
    const seconds = Math.max(60, Number(tokenBody.expires_in) || 3600);
    tokens.set(config.consumerKey, { value: accessToken, expiresAt: now + (seconds - 30) * 1000 });
  }

  const timestamp = timestampEAT();
  const password = Buffer.from(`${config.shortCode}${config.passKey}${timestamp}`).toString('base64');
  const response = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: config.shortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Daraja status verification is unavailable.');
  return response.json();
}

function settleSalePayment(db, payment) {
  const amount = Number(payment.callbackAmount);
  if (!Number.isSafeInteger(amount) || amount !== Number(payment.amount)) {
    throw new Error('The M-Pesa callback amount does not match the saved payment.');
  }
  if (!ObjectId.isValid(String(payment.saleId)) || !ObjectId.isValid(String(payment.branchId)) || !ObjectId.isValid(String(payment.licenseId))) {
    throw new Error('The M-Pesa payment is not linked to a valid sale scope.');
  }

  const oldPaid = { $convert: { input: { $ifNull: ['$paid_amount', 0] }, to: 'double', onError: 0, onNull: 0 } };
  const oldPending = { $convert: { input: { $ifNull: ['$payment_pending', '$sales_total'] }, to: 'double', onError: 0, onNull: 0 } };
  const nextPaid = { $add: [oldPaid, amount] };
  const nextPending = { $max: [0, { $subtract: [oldPending, amount] }] };
  const existingMethods = {
    $cond: [{ $eq: [{ $type: '$multi_payment' }, 'object'] }, '$multi_payment', {}],
  };
  return db.collection('sales').updateOne(
    {
      _id: new ObjectId(String(payment.saleId)),
      branch_id: new ObjectId(String(payment.branchId)),
      license: new ObjectId(String(payment.licenseId)),
      payment_status: { $in: ['Unpaid', 'Partialy Paid'] },
      mpesa_settled_payment_ids: { $ne: payment.id },
    },
    [
      {
        $set: {
          paid_amount: nextPaid,
          partial_balance: nextPaid,
          payment_pending: nextPending,
          payment_status: { $cond: [{ $eq: [nextPending, 0] }, 'Paid', 'Partialy Paid'] },
          payment_mode: '$payment_mode',
          multi_payment: {
            $mergeObjects: [
              existingMethods,
              { Mpesa: { $add: [{ $ifNull: ['$multi_payment.Mpesa', 0] }, amount] } },
            ],
          },
          mpesa_settled_payment_ids: {
            $setUnion: [{ $ifNull: ['$mpesa_settled_payment_ids', []] }, [payment.id]],
          },
          mpesa_receipts: {
            $concatArrays: [
              {
                $filter: {
                  input: { $ifNull: ['$mpesa_receipts', []] },
                  as: 'receipt',
                  cond: { $ne: ['$$receipt.paymentId', payment.id] },
                },
              },
              [{ paymentId: payment.id, mpesaReceiptNumber: payment.callbackReceiptNumber, amount }],
            ],
          },
          mpesa_pending_payments: {
            $filter: {
              input: { $ifNull: ['$mpesa_pending_payments', []] },
              as: 'pending',
              cond: { $ne: ['$$pending.splitIndex', payment.splitIndex] },
            },
          },
          updatedAt: new Date(),
        },
      },
    ]
  );
}

async function stateFor(db) {
  if (!db || typeof db.collection !== 'function') {
    throw Object.assign(new Error('The shop database is not available.'), { status: 503 });
  }
  const state = clients.get(db);
  if (state) {
    await state.ready;
    return state;
  }

  const config = configFromEnv();
  const adapter = new MongoPaymentAdapter(db);
  const claims = db.collection('mpesa_payment_claims');
  const ready = Promise.all([
    adapter.ready,
    claims.createIndex({ idempotencyKey: 1 }, { unique: true }),
    claims.createIndex({ saleId: 1, status: 1 }),
  ]);
  const mpesa = new MpesaStk(config, adapter);
  const stateRef = { config, adapter, claims, mpesa, ready };
  mpesa.onPaymentSettled((payment) => verifyAndSettle(db, stateRef, payment));
  clients.set(db, stateRef);
  await ready;
  return stateRef;
}

async function verifyAndSettle(db, state, payment) {
  if (payment.status !== 'SUCCESS') return false;
  const enriched = await state.adapter.getPayment(payment.id);
  if (!enriched || !enriched.checkoutRequestId || !enriched.callbackReceiptNumber) return false;
  try {
    const confirmation = await stkQuery(enriched.checkoutRequestId, state.config);
    if (String(confirmation.ResultCode) !== '0') return false;
    if (confirmation.CheckoutRequestID && confirmation.CheckoutRequestID !== enriched.checkoutRequestId) return false;
    if (confirmation.MpesaReceiptNumber && confirmation.MpesaReceiptNumber !== enriched.callbackReceiptNumber) return false;
    await db.collection('mpesa_payments').updateOne(
      { _id: enriched.id, status: 'SUCCESS' },
      { $set: { statusQueryVerifiedAt: new Date(), statusQueryResultCode: String(confirmation.ResultCode) } }
    );
    // A checkout intent has no sale document yet. Confirming it here makes
    // the STK result available to the till; the sale service links it only
    // after it has verified this status and is ready to commit the sale.
    if (!enriched.saleId && enriched.checkoutId) return true;
    const result = await settleSalePayment(db, enriched);
    if (!result.matchedCount) {
      const sale = await db.collection('sales').findOne({
        _id: new ObjectId(String(enriched.saleId)),
        branch_id: new ObjectId(String(enriched.branchId)),
        license: new ObjectId(String(enriched.licenseId)),
        mpesa_settled_payment_ids: enriched.id,
      });
      if (!sale) throw new Error('The scoped sale could not be settled.');
    }
    try {
      const { enqueue, REASONS } = require('../sync/outbox');
      enqueue({ collection: 'sales', documentId: new ObjectId(String(enriched.saleId)), reason: REASONS.SALE });
      require('../sync/nudge').nudgeSyncAgent();
    } catch (_) {
      // The sale sync scanner will deliver the committed payment update.
    }
    return true;
  } catch (_) {
    console.error('[MPESA] settlement verification failed', {
      checkoutRequestId: enriched.checkoutRequestId,
      resultCode: enriched.callbackResultCode,
      eventKey: enriched.id,
    });
    return false;
  }
}

async function initiatePayment({ db, saleId, checkoutId, branchId, licenseId, phoneNumber, amount, splitIndex = null }) {
  const normalizedAmount = Number(amount);
  if (!Number.isSafeInteger(normalizedAmount) || normalizedAmount < 1) {
    throw Object.assign(new Error('M-Pesa amounts must be positive whole KES.'), { status: 400 });
  }
  const checkoutPayment = Boolean(checkoutId);
  if ((!checkoutPayment && !ObjectId.isValid(String(saleId))) ||
      (checkoutPayment && (typeof checkoutId !== 'string' || !/^[a-f0-9-]{20,64}$/i.test(checkoutId))) ||
      !ObjectId.isValid(String(branchId)) || !ObjectId.isValid(String(licenseId))) {
    throw Object.assign(new Error('A valid scoped sale or checkout is required.'), { status: 400 });
  }
  if (splitIndex !== null && (!Number.isInteger(Number(splitIndex)) || Number(splitIndex) < 0 || Number(splitIndex) > 9)) {
    throw Object.assign(new Error('The M-Pesa split index is invalid.'), { status: 400 });
  }
  const normalizedPhone = String(phoneNumber || '').replace(/[\s+()-]/g, '');
  const stkPhone = normalizedPhone.startsWith('0') ? `254${normalizedPhone.slice(1)}` : normalizedPhone;
  if (!/^254[17]\d{8}$/.test(stkPhone)) {
    throw Object.assign(new Error('Enter a valid Kenyan M-Pesa phone number.'), { status: 400 });
  }

  const state = await stateFor(db);
  const idempotencyKey = checkoutPayment
    ? `checkout:${branchId}:${licenseId}:${checkoutId}`
    : splitIndex === null || splitIndex === undefined
      ? String(saleId)
      : `${saleId}-${Number(splitIndex)}`;
  const claims = state.claims;
  const existingPayment = await state.adapter.getPaymentByIdempotencyKey(idempotencyKey);
  if (existingPayment) {
    if ((checkoutPayment
      ? String(existingPayment.checkoutId) !== String(checkoutId)
      : String(existingPayment.saleId) !== String(saleId)) || Number(existingPayment.amount) !== normalizedAmount) {
      throw Object.assign(new Error('This M-Pesa idempotency key is already bound to another payment.'), { status: 409 });
    }
    return {
      checkoutRequestId: existingPayment.checkoutRequestId,
      merchantRequestId: existingPayment.merchantRequestId,
      paymentId: existingPayment.id,
      duplicate: true,
    };
  }

  const saleObjectId = saleId ? new ObjectId(String(saleId)) : null;
  const branchObjectId = new ObjectId(String(branchId));
  const licenseObjectId = new ObjectId(String(licenseId));
  const phoneHash = crypto.createHash('sha256').update(String(phoneNumber)).digest('hex');
  const claim = {
    idempotencyKey,
    ...(saleObjectId ? { saleId: saleObjectId } : {}),
    ...(checkoutPayment ? { checkoutId } : {}),
    branchId: branchObjectId,
    licenseId: licenseObjectId,
    splitIndex: splitIndex === null ? null : Number(splitIndex),
    amount: normalizedAmount,
    phoneHash,
    status: 'INITIATING',
    createdAt: new Date(),
  };
  try {
    await claims.insertOne(claim);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await state.adapter.getPaymentByIdempotencyKey(idempotencyKey);
    if (existing) {
      if ((checkoutPayment
        ? String(existing.checkoutId) !== String(checkoutId)
        : String(existing.saleId) !== String(saleId)) || Number(existing.amount) !== normalizedAmount) {
        throw Object.assign(new Error('This M-Pesa idempotency key is already bound to another payment.'), { status: 409 });
      }
      return {
        checkoutRequestId: existing.checkoutRequestId,
        merchantRequestId: existing.merchantRequestId,
        paymentId: existing.id,
        duplicate: true,
      };
    }
    throw Object.assign(new Error('An M-Pesa request with this idempotency key is already in progress.'), { status: 409 });
  }

  try {
    state.adapter.setContext({ saleId: saleObjectId, checkoutId: checkoutPayment ? checkoutId : undefined, branchId: branchObjectId, licenseId: licenseObjectId, splitIndex: splitIndex === null ? null : Number(splitIndex) });
    const reference = checkoutPayment ? String(checkoutId).slice(-12) : String(saleId).slice(-12);
    const result = await state.mpesa.initiatePayment({
      phoneNumber: stkPhone,
      amount: normalizedAmount,
      accountReference: reference,
      description: checkoutPayment ? `Lakenode checkout ${reference}` : `Lakenode sale ${reference}`,
      idempotencyKey,
    });
    await claims.updateOne(
      { idempotencyKey, status: 'INITIATING' },
      { $set: { status: 'STARTED', ...result, startedAt: new Date() } }
    );
    return result;
  } catch (error) {
    await claims.updateOne(
      { idempotencyKey, status: 'INITIATING' },
      { $set: { status: 'AMBIGUOUS', failedAt: new Date() } }
    );
    throw Object.assign(new Error('Daraja did not confirm whether the STK request was accepted. Check payment status before retrying.'), {
      status: 502,
      code: 'mpesa_initiation_ambiguous',
    });
  }
}

async function initiateCheckoutPayment(input) {
  return initiatePayment({ ...input, saleId: null, splitIndex: null });
}

async function checkoutPaymentStatus(db, { checkoutId, branchId, licenseId }) {
  const state = await stateFor(db);
  const idempotencyKey = `checkout:${branchId}:${licenseId}:${checkoutId}`;
  const payment = await state.adapter.getPaymentByIdempotencyKey(idempotencyKey);
  if (!payment || String(payment.checkoutId) !== String(checkoutId) ||
      String(payment.branchId) !== String(branchId) || String(payment.licenseId) !== String(licenseId)) {
    throw Object.assign(new Error('M-Pesa checkout was not found.'), { status: 404 });
  }
  const confirmed = payment.status === 'SUCCESS' && Boolean(payment.statusQueryVerifiedAt);
  return {
    status: confirmed ? 'CONFIRMED' : payment.status,
    confirmed,
    amount: Number(payment.amount),
    receiptNumber: confirmed ? payment.callbackReceiptNumber || null : null,
    paymentId: payment.id,
  };
}

async function claimCheckoutPayment(db, { checkoutId, branchId, licenseId, amount, saleRequestId }) {
  const state = await stateFor(db);
  const idempotencyKey = `checkout:${branchId}:${licenseId}:${checkoutId}`;
  const payment = await state.adapter.getPaymentByIdempotencyKey(idempotencyKey);
  if (!payment || String(payment.checkoutId) !== String(checkoutId) ||
      String(payment.branchId) !== String(branchId) || String(payment.licenseId) !== String(licenseId) ||
      payment.status !== 'SUCCESS' || !payment.statusQueryVerifiedAt || Number(payment.amount) !== Number(amount)) {
    throw Object.assign(new Error('Confirm the M-Pesa payment before saving this sale.'), { status: 409 });
  }
  const reserved = await db.collection('mpesa_payments').updateOne(
    {
      _id: payment.id,
      $or: [
        { saleRequestId: { $exists: false } },
        { saleRequestId: null },
        { saleRequestId: String(saleRequestId) },
      ],
    },
    { $set: { saleRequestId: String(saleRequestId) } }
  );
  if (!reserved.matchedCount) {
    throw Object.assign(new Error('This confirmed payment is already linked to another sale request.'), { status: 409 });
  }
  return payment;
}

async function linkCheckoutPaymentToSale(db, { paymentId, saleId, saleRequestId, branchId, licenseId }) {
  const result = await db.collection('mpesa_payments').updateOne(
    {
      _id: paymentId,
      saleRequestId: String(saleRequestId),
      branchId: new ObjectId(String(branchId)),
      licenseId: new ObjectId(String(licenseId)),
      status: 'SUCCESS',
      statusQueryVerifiedAt: { $type: 'date' },
      $or: [{ saleId: { $exists: false } }, { saleId: null }, { saleId: new ObjectId(String(saleId)) }],
    },
    { $set: { saleId: new ObjectId(String(saleId)), linkedAt: new Date() } }
  );
  if (!result.matchedCount) throw new Error('Confirmed M-Pesa payment could not be linked to the saved sale.');
  return true;
}

async function recordCallbackAndProcess(db, body) {
  const checkoutRequestId = body?.Body?.stkCallback?.CheckoutRequestID;
  const callback = body?.Body?.stkCallback;
  if (typeof checkoutRequestId !== 'string' || !callback || !Number.isInteger(callback.ResultCode)) {
    return { accepted: false, checkoutRequestId: null, resultCode: null };
  }
  const state = await stateFor(db);
  const payment = await state.adapter.getPaymentByCheckoutId(checkoutRequestId);
  if (!payment) return { accepted: false, checkoutRequestId, resultCode: callback.ResultCode };

  const items = callback.CallbackMetadata?.Item;
  const amount = parameterValue(items, 'Amount');
  const receipt = parameterValue(items, 'MpesaReceiptNumber');
  await state.adapter.updatePayment(payment.id, {
    callbackAmount: Number.isFinite(Number(amount)) ? Number(amount) : null,
    callbackResultCode: callback.ResultCode,
    ...(typeof receipt === 'string' ? { callbackReceiptNumber: receipt } : {}),
  });
  const result = await state.mpesa.processCallback(body);
  if (result.status === 'SUCCESS') {
    const saved = await state.adapter.getPayment(result.paymentId);
    if (saved) await verifyAndSettle(db, state, saved);
  }
  return { accepted: true, checkoutRequestId, resultCode: callback.ResultCode, eventKey: result.paymentId };
}

async function handleSettlement(req, payment) {
  // The configured per-tenant service handler performs query verification and
  // applies the sale update. This wrapper exists for callers that need an
  // explicit, request-scoped operation in tests and recovery tools.
  const state = await stateFor(req.db);
  const enriched = await state.adapter.getPayment(payment.id);
  if (!enriched) return false;
  return enriched.status === 'SUCCESS' && Boolean(enriched.statusQueryVerifiedAt);
}

module.exports = {
  allowedCallbackIps,
  callbackIpAllowed,
  configFromEnv,
  checkoutPaymentStatus,
  claimCheckoutPayment,
  handleSettlement,
  initiateCheckoutPayment,
  initiatePayment,
  linkCheckoutPaymentToSale,
  recordCallbackAndProcess,
  stateFor,
  verifyCallbackToken,
  _MongoPaymentAdapter: MongoPaymentAdapter,
  _stkQuery: stkQuery,
};
