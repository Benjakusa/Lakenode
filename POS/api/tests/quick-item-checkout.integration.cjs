'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ObjectId } = require('mongodb');
let mongo, db, BaseModel, items, sales, context;
before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('quick_item_checkout');
  await mongoose.connect(process.env.MONGODB_URI);
  db = mongoose.connection.db;
  BaseModel = require('../src/models/base.model');
  BaseModel.getDb = async () => db;
  BaseModel.database = db;
  context = { branchId: String(new ObjectId()), licenseId: String(new ObjectId()),
    userId: String(new ObjectId()), userName: 'Checkout test', salesPrefix: 'Q',
    stockManagement: true, allowCounterPriceOverride: false, branchSettings: {} };
  BaseModel.currentBranch = new ObjectId(context.branchId);
  BaseModel.license = new ObjectId(context.licenseId);
  BaseModel.loggedUser = new ObjectId(context.userId);
  await db.collection('branches').insertOne({ _id: new ObjectId(context.branchId),
    license: new ObjectId(context.licenseId), branch_name: 'Quick item fixture', sales_prefix: 'Q' });
  items = new (require('../src/repositories/item.repository'))();
  sales = require('../src/services/sale.service');
});
after(async () => { await mongoose.disconnect(); await mongo?.stop(); });

test('checkout rejects a removed selling unit before saving a sale or moving stock', async () => {
  const id = new ObjectId();
  await db.collection('items').insertOne({ _id: id, license: new ObjectId(context.licenseId),
    branch_id: new ObjectId(context.branchId), name: 'Retired feet pipe', unit: 'm',
    selling_units: [], selling_price: 100, company_price: 50,
    available_quantity: 20, quantity: 20, item_status: 'active', status: 1,
    tax: 0, tax_type: 'inclusive' });
  const before = await db.collection('items').findOne({ _id: id });
  const count = await db.collection('sales').countDocuments();
  const result = await sales.processSale({ sales_total: '320', payment_mode: 'Cash',
    multi_payment: { Cash: 320 }, customer_name: 'Walk-In-Customer',
    items: [{ item_id: String(id), item_unit: 'ft', item_quantity: '10',
      item_price_total: '320', sale_inline_item_price: '32', tax: 0, tax_type: 'inclusive' }],
  }, '', 'Add', context);
  assert.equal(result.status, false);
  assert.match(result.message, /selling unit is no longer configured/);
  assert.equal(await db.collection('sales').countDocuments(), count);
  assert.deepEqual(await db.collection('items').findOne({ _id: id }), before);
});

test('create Quick Item then pay its inclusive entered price using the persisted catalogue', async () => {
  const created = await items.createInstantItem({ items_name: '2-inch pipe 2KG',
    items_quantity: 1, items_selling_price: '70', items_tax: '5', items_tax_type: 'inclusive' }, context);
  assert.equal(created.status, true, created.message);
  const stored = await db.collection('items').findOne({ name: '2-inch pipe 2KG' });
  assert.equal(stored.item_status, 'instant');
  assert.equal(stored.creation_origin.operation, 'quick_item');
  assert.equal(stored.creation_origin.actor_name, context.userName);
  const result = await sales.processSale({ sales_total: '70', payment_mode: 'Cash',
    multi_payment: { Cash: 70 }, customer_name: 'Walk-In-Customer',
    items: [{ item_id: String(stored._id), item_quantity: '1', item_price_total: '70',
      sale_inline_item_price: '70', tax: 5, tax_type: 'inclusive', item_status: 'instant' }],
  }, '', 'Add', context);
  assert.equal(result.status, true, JSON.stringify(result));
  const saved = await db.collection('sales').findOne({ 'items.item_id': String(stored._id) });
  assert.ok(saved, 'checkout persisted a financial sale');
  assert.equal(Number(saved.sales_total), 70);
  assert.equal(saved.items[0].pricing.source, 'quick_item');
  assert.equal(saved.items[0].pricing.selling_price, 70);
  assert.equal((await db.collection('items').findOne({ _id: stored._id })).available_quantity, 1);
});

test('M-Pesa split validates the full bill and keeps its tender pending until settlement', async () => {
  const itemId = new ObjectId();
  await db.collection('items').insertOne({ _id: itemId, license: new ObjectId(context.licenseId),
    branch_id: new ObjectId(context.branchId), name: 'M-Pesa split fixture', unit: 'Pc',
    selling_price: 1000, company_price: 500, available_quantity: 5, quantity: 5,
    item_status: 'active', status: 1, tax: 0, tax_type: 'inclusive', track_inventory: false });
  const before = await db.collection('sales').countDocuments();
  const rejected = await sales.processSale({ sales_total: '1000', payment_mode: 'Cash, Mpesa',
    multi_payment: { Cash: 600, Mpesa: 300 }, mpesa_phone_number: '0712345678',
    customer_name: 'Walk-In-Customer',
    items: [{ item_id: String(itemId), item_quantity: '1', item_price_total: '1000',
      sale_inline_item_price: '1000', tax: 0, tax_type: 'inclusive' }],
  }, '', 'Add', context);
  assert.equal(rejected.status, false);
  assert.match(rejected.message, /Payment total does not match/);
  assert.equal(await db.collection('sales').countDocuments(), before);

  const mpesaService = require('../src/services/mpesa.service');
  const originalInitiate = mpesaService.initiatePayment;
  const requests = [];
  mpesaService.initiatePayment = async (request) => {
    requests.push(request);
    return { paymentId: 'test-payment', checkoutRequestId: 'test-checkout' };
  };
  try {
    const saved = await sales.processSale({ sales_total: '1000', payment_mode: 'Cash, Mpesa',
      multi_payment: { Cash: 600, Mpesa: 400 }, mpesa_phone_number: '0712345678',
      customer_name: 'Walk-In-Customer',
      items: [{ item_id: String(itemId), item_quantity: '1', item_price_total: '1000',
        sale_inline_item_price: '1000', tax: 0, tax_type: 'inclusive' }],
    }, '', 'Add', context);
    assert.equal(saved.status, true, JSON.stringify(saved));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].amount, 400);
    assert.equal(requests[0].phoneNumber, '0712345678');
    const sale = await db.collection('sales').findOne({ _id: new ObjectId(String(saved.data._id)) });
    assert.equal(sale.payment_status, 'Partialy Paid');
    assert.equal(sale.paid_amount, 600);
    assert.equal(sale.payment_pending, 400);
    assert.deepEqual(sale.multi_payment, { Cash: 600 });
    assert.deepEqual(sale.mpesa_pending_payments.map(({ amount }) => amount), [400]);
  } finally {
    mpesaService.initiatePayment = originalInitiate;
  }
});

test('Daraja duplicate initiation is idempotent and callback waits for STK Query verification', async () => {
  const envNames = ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_SHORTCODE',
    'MPESA_PASSKEY', 'MPESA_CALLBACK_URL', 'MPESA_CALLBACK_SECRET_TOKEN', 'MPESA_ENVIRONMENT', 'ENCRYPTION_KEY'];
  const previousEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
  Object.assign(process.env, {
    MPESA_CONSUMER_KEY: 'sandbox-key', MPESA_CONSUMER_SECRET: 'sandbox-secret',
    MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'sandbox-passkey',
    MPESA_CALLBACK_URL: 'https://example.test/api/mpesa/callback',
    MPESA_CALLBACK_SECRET_TOKEN: 'callback-token', MPESA_ENVIRONMENT: 'sandbox',
    ENCRYPTION_KEY: 'integration-encryption-key',
  });
  const originalFetch = global.fetch;
  let stkRequests = 0;
  let querySuccess = false;
  global.fetch = async (url) => {
    if (String(url).includes('/oauth/')) return { ok: true, json: async () => ({ access_token: 'sandbox-access-token', expires_in: 3600 }) };
    if (String(url).includes('/processrequest')) {
      stkRequests += 1;
      return { ok: true, json: async () => ({ MerchantRequestID: 'merchant-1', CheckoutRequestID: 'checkout-1', ResponseCode: '0' }) };
    }
    return { ok: true, json: async () => ({ ResultCode: querySuccess ? '0' : '1032', ResultDesc: 'sandbox query result', CheckoutRequestID: 'checkout-1' }) };
  };
  try {
    const saleId = new ObjectId();
    await db.collection('sales').insertOne({ _id: saleId,
      branch_id: new ObjectId(context.branchId), license: new ObjectId(context.licenseId),
      sales_total: 1000, items_total: 1000, paid_amount: 600, partial_balance: 600,
      payment_pending: 400, payment_status: 'Partialy Paid', payment_mode: 'Cash, Mpesa',
      multi_payment: { Cash: 600 }, mpesa_pending_payments: [{ amount: 400, splitIndex: null, status: 'PENDING' }] });
    const mpesaService = require('../src/services/mpesa.service');
    const request = { db, saleId, branchId: context.branchId, licenseId: context.licenseId,
      phoneNumber: '0712345678', amount: 400 };
    const started = await mpesaService.initiatePayment(request);
    const duplicate = await mpesaService.initiatePayment(request);
    assert.equal(stkRequests, 1);
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.paymentId, started.paymentId);

    const callback = { Body: { stkCallback: {
      MerchantRequestID: 'merchant-1', CheckoutRequestID: 'checkout-1', ResultCode: 0,
      ResultDesc: 'The service request is successful',
      CallbackMetadata: { Item: [{ Name: 'Amount', Value: 400 }, { Name: 'MpesaReceiptNumber', Value: 'QWE123' }] },
    } } };
    await mpesaService.recordCallbackAndProcess(db, callback);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const unverified = await db.collection('sales').findOne({ _id: saleId });
    assert.equal(unverified.paid_amount, 600, 'callback alone must not settle the sale');
    querySuccess = true;
    await mpesaService.recordCallbackAndProcess(db, callback);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const settled = await db.collection('sales').findOne({ _id: saleId });
    assert.equal(settled.paid_amount, 1000);
    assert.equal(settled.payment_pending, 0);
    assert.equal(settled.payment_status, 'Paid');
    assert.equal(settled.multi_payment.Mpesa, 400);
    assert.equal(settled.mpesa_receipts[0].mpesaReceiptNumber, 'QWE123');
  } finally {
    global.fetch = originalFetch;
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('eTIMS timeout is journaled as ambiguous and never auto-resubmitted', async () => {
  const envNames = ['ETIMS_PIN', 'ETIMS_BRANCH_ID', 'ETIMS_DEVICE_SERIAL', 'ETIMS_ENVIRONMENT', 'ENCRYPTION_KEY'];
  const previousEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
  Object.assign(process.env, {
    ETIMS_PIN: 'A123456789Z', ETIMS_BRANCH_ID: '00', ETIMS_DEVICE_SERIAL: 'test-device',
    ETIMS_ENVIRONMENT: 'sandbox', ENCRYPTION_KEY: 'integration-encryption-key',
  });
  const originalFetch = global.fetch;
  let fiscalWrites = 0;
  global.fetch = async (url) => {
    if (String(url).includes('/saveTrnsSalesOsdc')) fiscalWrites += 1;
    throw new Error('simulated network timeout');
  };
  try {
    const licenseId = new ObjectId(context.licenseId);
    const saleId = new ObjectId();
    const { encryptField } = require('../src/utils/secret-field');
    await db.collection('etims_devices').insertOne({ licenseId, branchId: '00',
      cmcKey: encryptField('sandbox-cmc-key'), environment: 'sandbox' });
    await db.collection('sales').insertOne({ _id: saleId, license: licenseId,
      branch_id: new ObjectId(context.branchId), sales_id: 'ETIMS-TEST-1',
      sales_total: 116, items_total: 116, tax: 16, customer_name: 'Fiscal test',
      items: [{ item_name: 'Mapped item', item_quantity: 1, total_amount: 116, tax_amount: 16,
        etims_item_code: 'KE1ABC0000001', etims_class_code: '5059690800',
        etims_tax_type_code: 'B', etims_tax_rate: 16,
        etims_qty_unit_code: 'U', etims_pkg_unit_code: 'NT' }] });
    const etims = require('../src/services/etims.service');
    await assert.rejects(etims.submitSale(db, { saleId, branchId: context.branchId, licenseId }),
      (error) => error.status === 502 && error.code === 'etims_submission_ambiguous');
    const journal = await db.collection('etims_invoices').findOne({ saleId });
    assert.equal(journal.status, 'AMBIGUOUS');
    await assert.rejects(etims.submitSale(db, { saleId, branchId: context.branchId, licenseId }),
      (error) => error.status === 409);
    assert.equal(fiscalWrites, 1);
  } finally {
    global.fetch = originalFetch;
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('eTIMS invoice uses the full sale amount when payment is split', async () => {
  const envNames = ['ETIMS_PIN', 'ETIMS_BRANCH_ID', 'ETIMS_DEVICE_SERIAL', 'ETIMS_ENVIRONMENT', 'ENCRYPTION_KEY'];
  const previousEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
  Object.assign(process.env, {
    ETIMS_PIN: 'A123456789Z', ETIMS_BRANCH_ID: '00', ETIMS_DEVICE_SERIAL: 'test-device',
    ETIMS_ENVIRONMENT: 'sandbox', ENCRYPTION_KEY: 'integration-encryption-key',
  });
  const originalFetch = global.fetch;
  let sentInvoice;
  global.fetch = async (url, options) => {
    if (String(url).includes('/saveTrnsSalesOsdc')) sentInvoice = JSON.parse(options.body);
    return { ok: true, status: 200, json: async () => ({ resultCd: '000', resultMsg: 'success', resultDt: '20261213120000', data: { rcptNo: 'ETIMS-RECEIPT' } }) };
  };
  try {
    const licenseId = new ObjectId(context.licenseId);
    const saleId = new ObjectId();
    const { encryptField } = require('../src/utils/secret-field');
    await db.collection('etims_devices').updateOne({ licenseId, branchId: '00' }, { $set: {
      licenseId, branchId: '00', cmcKey: encryptField('sandbox-cmc-key'), environment: 'sandbox',
    } }, { upsert: true });
    await db.collection('sales').insertOne({ _id: saleId, license: licenseId,
      branch_id: new ObjectId(context.branchId), sales_id: 'ETIMS-SPLIT-1',
      sales_total: 1000, items_total: 1000, tax: 0, payment_status: 'Partialy Paid',
      payment_mode: 'Cash, Mpesa', multi_payment: { Cash: 600 }, payment_pending: 400,
      items: [{ item_name: 'Mapped item', item_quantity: 1, total_amount: 1000, tax_amount: 0,
        etims_item_code: 'KE1ABC0000001', etims_class_code: '5059690800',
        etims_tax_type_code: 'A', etims_tax_rate: 0,
        etims_qty_unit_code: 'U', etims_pkg_unit_code: 'NT' }] });
    const etims = require('../src/services/etims.service');
    const result = await etims.submitSale(db, { saleId, branchId: context.branchId, licenseId });
    assert.equal(result.status, 'SUBMITTED');
    assert.equal(sentInvoice.totAmt, 1000);
    assert.equal(sentInvoice.itemList.reduce((sum, line) => sum + line.totAmt, 0), 1000);
    assert.equal((await db.collection('sales').findOne({ _id: saleId })).etims_status, 'SUBMITTED');
  } finally {
    global.fetch = originalFetch;
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('file import stores a shared creation batch and re-import cannot rewrite it', async () => {
  items.checkPlan = async () => 100;
  const makeRow = (name, sku) => ({ name, itemid: sku, category_name: 'Audit fixture',
    discount_amount: 0, discount_percentage: 0, tax: 0, tax_type: 'exclusive',
    mrp_price: 10, company_price: 5, selling_price: 10, available_quantity: 0, unit: 'Pc', sort_order: 0,
    creation_origin: { actor_name: 'forged' } });
  const rows = [makeRow('Audit first', 'AUDIT-1'), makeRow('Audit second', 'AUDIT-2')];
  const result = await items.importItems(rows, context);
  assert.equal(result.status, true, JSON.stringify(result));
  const created = await db.collection('items').find({ itemid: { $in: ['AUDIT-1', 'AUDIT-2'] } }).sort({itemid:1}).toArray();
  assert.equal(created.length, 2);
  assert.equal(created[0].creation_origin.operation, 'item_import');
  assert.equal(created[0].creation_origin.actor_name, context.userName);
  assert.equal(created[0].creation_origin.request_id, created[1].creation_origin.request_id);
  const again = await items.importItems(rows.map(r => ({ ...r, selling_price: 11 })), context);
  assert.equal(again.status, true, JSON.stringify(again));
  const changed = await db.collection('items').findOne({ _id: created[0]._id });
  assert.deepEqual(changed.creation_origin, created[0].creation_origin);
  assert.equal(changed.selling_price, 11);
});

test('Add Item persists provenance and item details expose it', async () => {
  const result = await items.upsertItem({ name: 'Audit add form', itemid: 'AUDIT-FORM',
    selling_price: 12, available_quantity: 0, unit: 'Pc' }, '', {
    ...context, loggedUserId: context.userId, loggedUserName: context.userName });
  assert.equal(result.status, true, JSON.stringify(result));
  const stored = await db.collection('items').findOne({ name: 'Audit add form' });
  assert.equal(stored.creation_origin.operation, 'add_item');
  assert.equal(stored.creation_origin.actor_id, context.userId);
  const detail = await items.getItemTableRow(String(stored._id), context);
  assert.equal(detail.status, true, JSON.stringify(detail));
  assert.equal(detail.data.creation_origin.request_id, stored.creation_origin.request_id);
});
