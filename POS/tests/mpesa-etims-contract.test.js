'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const mpesa = require('../api/src/services/mpesa.service');
const etims = require('../api/src/services/etims.service');

test('M-Pesa callback token uses constant-time equality and configured IP allow-list', () => {
  const previousToken = process.env.MPESA_CALLBACK_SECRET_TOKEN;
  const previousIps = process.env.MPESA_ALLOWED_IPS;
  process.env.MPESA_CALLBACK_SECRET_TOKEN = 'sandbox-callback-secret';
  process.env.MPESA_ALLOWED_IPS = '196.201.214.200,127.0.0.1';
  try {
    assert.equal(mpesa.verifyCallbackToken('sandbox-callback-secret'), true);
    assert.equal(mpesa.verifyCallbackToken('wrong-secret'), false);
    assert.equal(mpesa.callbackIpAllowed('::ffff:127.0.0.1'), true);
    assert.equal(mpesa.callbackIpAllowed('203.0.113.8'), false);
  } finally {
    if (previousToken === undefined) delete process.env.MPESA_CALLBACK_SECRET_TOKEN;
    else process.env.MPESA_CALLBACK_SECRET_TOKEN = previousToken;
    if (previousIps === undefined) delete process.env.MPESA_ALLOWED_IPS;
    else process.env.MPESA_ALLOWED_IPS = previousIps;
  }
});

test('M-Pesa callback route rejects a missing token and an unlisted source IP', async () => {
  const previousToken = process.env.MPESA_CALLBACK_SECRET_TOKEN;
  const previousIps = process.env.MPESA_ALLOWED_IPS;
  process.env.MPESA_CALLBACK_SECRET_TOKEN = 'callback-route-test';
  process.env.MPESA_ALLOWED_IPS = '127.0.0.1';
  try {
    const router = require('../api/src/routes/mpesa.routes');
    const route = router.stack.find((layer) => layer.route?.path === '/callback').route;
    const handler = route.stack[route.stack.length - 1].handle;
    const response = () => ({
      code: 200,
      body: null,
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; return this; },
    });
    const missingToken = response();
    await handler({ ip: '127.0.0.1', query: {}, body: {}, db: {} }, missingToken);
    assert.equal(missingToken.code, 403);
    const wrongIp = response();
    await handler({ ip: '203.0.113.8', query: { token: 'callback-route-test' }, body: {}, db: {} }, wrongIp);
    assert.equal(wrongIp.code, 403);
  } finally {
    if (previousToken === undefined) delete process.env.MPESA_CALLBACK_SECRET_TOKEN;
    else process.env.MPESA_CALLBACK_SECRET_TOKEN = previousToken;
    if (previousIps === undefined) delete process.env.MPESA_ALLOWED_IPS;
    else process.env.MPESA_ALLOWED_IPS = previousIps;
  }
});

test('eTIMS line mapper requires explicit KRA item, class, tax, and unit mappings', () => {
  assert.throws(() => etims.buildSalesTrnsItems({ items: [{ item_name: 'Tea', item_quantity: 1, total_amount: 100, tax_amount: 0 }] }), /missing KRA item/);
  const [line] = etims.buildSalesTrnsItems({ items: [{
    item_name: 'Tea', item_quantity: 2, total_amount: 200, tax_amount: 0,
    etims_item_code: 'KE1ABC0000001', etims_class_code: '5020170600',
    etims_tax_type_code: 'A', etims_tax_rate: 0,
    etims_qty_unit_code: 'U', etims_pkg_unit_code: 'NT',
  }] });
  assert.equal(line.qty, 2);
  assert.equal(line.taxblAmt, 200);
  assert.equal(line.taxTyCd, 'A');
});
