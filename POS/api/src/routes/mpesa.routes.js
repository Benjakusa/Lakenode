'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { ObjectId } = require('mongodb');
const mpesa = require('../services/mpesa.service');
const { protect } = require('../middleware/auth');

const router = express.Router();
const callbackLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Callback rate limit exceeded.' },
});
const initiateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many payment requests. Retry the same sale request.' },
});

function trustedScope(req) {
  const tenant = req.tenantContext || {};
  const user = req.user || {};
  const branchId = tenant.branchId || req.session?.selectedBranchId || user.branch_id;
  const licenseId = tenant.licenseId || user.license_id || user.license;
  if (!ObjectId.isValid(String(branchId || '')) || !ObjectId.isValid(String(licenseId || ''))) {
    throw Object.assign(new Error('The active branch and license are required.'), { status: 403 });
  }
  return { branchId, licenseId };
}

router.post('/stkpush', initiateLimit, protect, async (req, res) => {
  try {
    const { saleId, phoneNumber, amount, splitIndex } = req.body || {};
    const { branchId, licenseId } = trustedScope(req);
    if (!ObjectId.isValid(String(saleId || ''))) return res.status(400).json({ error: 'A valid saleId is required.' });
    const sale = await req.db.collection('sales').findOne({
      _id: new ObjectId(String(saleId)), branch_id: new ObjectId(String(branchId)), license: new ObjectId(String(licenseId)),
    });
    if (!sale) return res.status(404).json({ error: 'Sale not found in the active branch.' });
    const pending = (sale.mpesa_pending_payments || []).find((row) => Number(row.splitIndex) === Number(splitIndex ?? 0) && row.status === 'PENDING');
    if (!pending || Number(pending.amount) !== Number(amount)) return res.status(409).json({ error: 'The requested amount is not a pending M-Pesa split for this sale.' });
    const result = await mpesa.initiatePayment({ db: req.db, saleId, branchId, licenseId, phoneNumber, amount, splitIndex: splitIndex === undefined ? null : splitIndex });
    res.status(202).json({ status: 'PENDING', paymentId: result.paymentId, checkoutRequestId: result.checkoutRequestId, duplicate: Boolean(result.duplicate) });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not start M-Pesa payment.' });
  }
});

// Collect and verify M-Pesa before the till commits the sale document.
router.post('/checkout/stkpush', initiateLimit, protect, async (req, res) => {
  try {
    const { checkoutId, phoneNumber, amount } = req.body || {};
    const { branchId, licenseId } = trustedScope(req);
    const result = await mpesa.initiateCheckoutPayment({
      db: req.db,
      checkoutId,
      branchId,
      licenseId,
      phoneNumber,
      amount,
    });
    res.status(202).json({
      status: 'PENDING',
      checkoutId,
      paymentId: result.paymentId,
      checkoutRequestId: result.checkoutRequestId,
      duplicate: Boolean(result.duplicate),
    });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not start M-Pesa payment.' });
  }
});

router.get('/checkout/:checkoutId/status', initiateLimit, protect, async (req, res) => {
  try {
    const { branchId, licenseId } = trustedScope(req);
    const result = await mpesa.checkoutPaymentStatus(req.db, {
      checkoutId: req.params.checkoutId,
      branchId,
      licenseId,
    });
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not retrieve M-Pesa payment status.' });
  }
});

router.post('/callback', callbackLimit, async (req, res) => {
  if (!mpesa.callbackIpAllowed(req.ip)) return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden' });
  if (!mpesa.verifyCallbackToken(req.query?.token)) return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden' });
  // Daraja expects its acknowledgement promptly. Processing and status
  // verification continue after the response; neither can hold the callback.
  res.status(200).json({ ResultCode: 0, ResultDesc: 'Success' });
  setImmediate(() => {
    mpesa.recordCallbackAndProcess(req.db, req.body).catch((error) => {
      console.error('[MPESA] callback processing failed', { code: error.code || error.name || 'callback_error' });
    });
  });
});

module.exports = router;
