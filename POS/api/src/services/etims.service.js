'use strict';

const { ObjectId } = require('mongodb');
const { encryptField, decryptField } = require('../utils/secret-field');


function configFromEnv() {
  const environment = process.env.ETIMS_ENVIRONMENT || 'sandbox';
  if (!['sandbox', 'production'].includes(environment)) {
    throw Object.assign(new Error('ETIMS_ENVIRONMENT must be sandbox or production.'), { status: 503 });
  }
  const required = ['ETIMS_PIN', 'ETIMS_BRANCH_ID', 'ETIMS_DEVICE_SERIAL'];
  if (required.some((key) => !String(process.env[key] || '').trim())) {
    throw Object.assign(new Error('eTIMS is not configured.'), { status: 503 });
  }
  return {
    pin: process.env.ETIMS_PIN.trim(),
    branchId: process.env.ETIMS_BRANCH_ID.trim(),
    deviceSerial: process.env.ETIMS_DEVICE_SERIAL.trim(),
    environment,
  };
}

async function clientFor(environment, pin, branchId, cmcKey) {
  const { EtimsClient } = await import('kra-etims-oscu-sdk');
  return new EtimsClient({
    mode: 'OSCU',
    environment,
    pin,
    branchId,
    ...(cmcKey ? { communicationKey: cmcKey } : {}),
    timeoutMs: 15000,
  });
}

async function initializeDevice(db, { licenseId }) {
  if (!ObjectId.isValid(String(licenseId))) throw Object.assign(new Error('A valid license scope is required.'), { status: 400 });
  const config = configFromEnv();
  const devices = db.collection('etims_devices');
  await devices.createIndex({ licenseId: 1, branchId: 1 }, { unique: true });
  const client = await clientFor(config.environment, config.pin, config.branchId);
  const result = await client.oscu.init.initialize({
    tin: config.pin,
    bhfId: config.branchId,
    dvcSrlNo: config.deviceSerial,
  });
  if (!result?.info?.cmcKey) throw new Error('eTIMS device initialization returned no communication key.');
  await devices.updateOne(
    { licenseId: new ObjectId(String(licenseId)), branchId: config.branchId },
    { $set: {
      licenseId: new ObjectId(String(licenseId)),
      branchId: config.branchId,
      pin: encryptField(config.pin),
      cmcKey: encryptField(result.info.cmcKey),
      deviceSerial: config.deviceSerial,
      environment: config.environment,
      initializedAt: new Date(),
    } },
    { upsert: true }
  );
  // Never return the communication key to a route or log.
  return { initialized: true, branchId: config.branchId, environment: config.environment };
}

function buildSalesTrnsItems(sale) {
  if (!Array.isArray(sale.items) || !sale.items.length) throw new Error('The sale has no fiscal line items.');
  return sale.items.map((line, index) => {
    const itemCd = line.etims_item_code || line.etimsItemCode;
    const itemClsCd = line.etims_class_code || line.etimsClassCode;
    const taxTyCd = line.etims_tax_type_code || line.etimsTaxTypeCode;
    const qtyUnitCd = line.etims_qty_unit_code || line.etimsQtyUnitCode;
    const pkgUnitCd = line.etims_pkg_unit_code || line.etimsPkgUnitCode;
    const taxRate = Number(line.etims_tax_rate);
    if (![itemCd, itemClsCd, taxTyCd, qtyUnitCd, pkgUnitCd].every((value) => typeof value === 'string' && value.trim()) || !['A', 'B', 'C', 'D', 'E'].includes(taxTyCd) || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      throw new Error(`Sale line ${index + 1} is missing KRA item, class, tax, or unit mapping.`);
    }
    const qty = Number(line.item_quantity ?? line.quantity);
    const total = Number(line.total_amount ?? line.total);
    const tax = Number(line.tax_amount || 0);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(total) || total < 0 || !Number.isFinite(tax) || tax < 0 || tax > total) {
      throw new Error(`Sale line ${index + 1} has invalid fiscal quantities or amounts.`);
    }
    const taxable = total - tax;
    return {
      itemSeq: index + 1,
      itemClsCd,
      itemCd,
      itemNm: String(line.item_name || line.name || `Item ${index + 1}`).slice(0, 200),
      bcd: line.barcode_id || null,
      pkgUnitCd,
      pkg: qty,
      qtyUnitCd,
      qty,
      prc: qty ? total / qty : 0,
      splyAmt: taxable,
      dcRt: Number(line.item_discount_percentage || 0),
      dcAmt: Number(line.item_discount || 0),
      isrccCd: null,
      isrccNm: null,
      isrcRt: null,
      isrcAmt: null,
      taxTyCd,
      taxRate,
      taxblAmt: taxable,
      totTaxAmt: tax,
      totAmt: total,
    };
  });
}

async function submitSale(db, { saleId, branchId, licenseId }) {
  if (![saleId, branchId, licenseId].every((id) => ObjectId.isValid(String(id)))) {
    throw Object.assign(new Error('A valid scoped sale is required.'), { status: 400 });
  }
  const scope = { _id: new ObjectId(String(saleId)), branch_id: new ObjectId(String(branchId)), license: new ObjectId(String(licenseId)) };
  const sale = await db.collection('sales').findOne(scope);
  if (!sale) throw Object.assign(new Error('Sale not found in the active branch.'), { status: 404 });
  const config = configFromEnv();
  const devices = db.collection('etims_devices');
  const device = await devices.findOne({ licenseId: new ObjectId(String(licenseId)), branchId: config.branchId });
  if (!device?.cmcKey) throw Object.assign(new Error('Initialize the eTIMS device before submitting sales.'), { status: 409 });
  const journal = db.collection('etims_invoices');
  await journal.createIndex({ licenseId: 1, saleId: 1 }, { unique: true });
  const existing = await journal.findOne({ licenseId: new ObjectId(String(licenseId)), saleId: scope._id });
  if (existing) {
    if (existing.status === 'SUBMITTED') return { status: 'SUBMITTED', receipt: existing.receipt || null, duplicate: true };
    throw Object.assign(new Error('This invoice is already pending reconciliation; it will not be resubmitted automatically.'), { status: 409 });
  }
  const { EtimsClient, toEtimsDate, toEtimsDateTime, roundEtimsAmount, salesSaveRequestSchema } = await import('kra-etims-oscu-sdk');
  const lineItems = buildSalesTrnsItems(sale);
  const now = new Date();
  const total = Number(sale.sales_total ?? sale.items_total);
  const taxTotal = Number(sale.tax || 0);
  const lineTotal = lineItems.reduce((sum, line) => sum + line.totAmt, 0);
  const lineTax = lineItems.reduce((sum, line) => sum + line.totTaxAmt, 0);
  if (!Number.isFinite(total) || !Number.isFinite(taxTotal) || Math.abs(lineTotal - total) > 0.01 || Math.abs(lineTax - taxTotal) > 0.01) {
    throw new Error('Sale lines do not reconcile to the full eTIMS sale total and tax.');
  }
  const taxableTotal = total - taxTotal;
  const categories = ['A', 'B', 'C', 'D', 'E'];
  const taxBuckets = Object.fromEntries(categories.map((category) => [category, { taxable: 0, tax: 0, rates: new Set() }]));
  lineItems.forEach((line) => {
    const bucket = taxBuckets[line.taxTyCd];
    bucket.taxable += line.taxblAmt;
    bucket.tax += line.totTaxAmt;
    bucket.rates.add(line.taxRate);
  });
  for (const [category, values] of Object.entries(taxBuckets)) {
    if (values.rates.size > 1) throw new Error(`eTIMS tax category ${category} contains multiple rates.`);
  }
  const bucketTaxable = Object.fromEntries(categories.map((category) => [`taxblAmt${category}`, roundEtimsAmount(taxBuckets[category].taxable)]));
  const bucketTax = Object.fromEntries(categories.map((category) => [`taxAmt${category}`, roundEtimsAmount(taxBuckets[category].tax)]));
  const bucketRates = Object.fromEntries(categories.map((category) => [`taxRt${category}`, taxBuckets[category].rates.values().next().value || 0]));
  const counter = await db.collection('etims_invoice_counters').findOneAndUpdate(
    { licenseId: new ObjectId(String(licenseId)), branchId: config.branchId },
    { $inc: { nextNumber: 1 }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' }
  );
  const invoiceNumber = Number((counter.value || counter).nextNumber);
  const request = {
    tin: config.pin,
    bhfId: config.branchId,
    cmcKey: decryptField(device.cmcKey),
    trdInvcNo: String(sale.sales_id || sale._id),
    invcNo: invoiceNumber,
    orgInvcNo: 0,
    custTin: sale.customer_tin || null,
    custNm: sale.customer_name || 'Walk-in customer',
    rcptTyCd: 'S',
    pmtTyCd: null,
    salesSttsCd: '02',
    cfmDt: toEtimsDateTime(now),
    salesDt: toEtimsDate(now),
    stockRlsDt: toEtimsDateTime(now),
    cnclReqDt: null, cnclDt: null, rfdDt: null, rfdRsnCd: null,
    totItemCnt: lineItems.length,
    ...bucketTaxable,
    ...bucketRates,
    ...bucketTax,
    totTaxblAmt: roundEtimsAmount(taxableTotal),
    totTaxAmt: roundEtimsAmount(taxTotal),
    totAmt: roundEtimsAmount(total),
    prchrAcptcYn: 'N',
    remark: null,
    regrId: String(sale.created_by_id || 'system').slice(0, 20),
    regrNm: String(sale.created_by || 'Lakenode').slice(0, 60),
    modrId: String(sale.updated_by_id || sale.created_by_id || 'system').slice(0, 20),
    modrNm: String(sale.updated_by || sale.created_by || 'Lakenode').slice(0, 60),
    receipt: { custTin: sale.customer_tin || null, custMblNo: sale.customer_phone || null, rcptPbctDt: toEtimsDateTime(now), prchrAcptcYn: 'N' },
    itemList: lineItems,
  };
  Object.assign(request, salesSaveRequestSchema.parse(request));
  await journal.insertOne({
    licenseId: new ObjectId(String(licenseId)), saleId: scope._id,
    branchId: scope.branch_id, status: 'SENDING', createdAt: now,
  });
  try {
    const client = new EtimsClient({ mode: 'OSCU', environment: config.environment, pin: config.pin, branchId: config.branchId, communicationKey: decryptField(device.cmcKey), timeoutMs: 15000 });
    const response = await client.oscu.sales.save(request);
    await journal.updateOne({ licenseId: new ObjectId(String(licenseId)), saleId: scope._id }, { $set: { status: 'SUBMITTED', responseCode: response?.resultCd || null, receipt: response?.data || response, completedAt: new Date() } });
    await db.collection('sales').updateOne(scope, { $set: { etims_status: 'SUBMITTED', etims_submitted_at: new Date() } });
    return { status: 'SUBMITTED', receipt: response?.data || null };
  } catch (error) {
    // A fiscal write timeout is ambiguous; never retry it automatically. The
    // SDK does not expose an issued-sales search endpoint, so reconciliation
    // must be completed by the operator before another submission is allowed.
    await journal.updateOne({ licenseId: new ObjectId(String(licenseId)), saleId: scope._id }, { $set: { status: 'AMBIGUOUS', failureCode: error?.name || 'network_error', failedAt: new Date() } });
    await db.collection('sales').updateOne(scope, { $set: { etims_status: 'AMBIGUOUS' } });
    throw Object.assign(new Error('eTIMS did not confirm whether this invoice was accepted. It is blocked from automatic resubmission and needs reconciliation.'), { status: 502, code: 'etims_submission_ambiguous' });
  }
}

module.exports = { buildSalesTrnsItems, configFromEnv, initializeDevice, submitSale };
