'use strict';

const express = require('express');
const { ObjectId } = require('mongodb');
const etims = require('../services/etims.service');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

function scopeFor(req) {
  const tenant = req.tenantContext || {};
  const user = req.user || {};
  const branchId = tenant.branchId || req.session?.selectedBranchId || user.branch_id;
  const licenseId = tenant.licenseId || user.license_id || user.license;
  if (!ObjectId.isValid(String(branchId || '')) || !ObjectId.isValid(String(licenseId || ''))) {
    throw Object.assign(new Error('The active branch and license are required.'), { status: 403 });
  }
  return { branchId, licenseId };
}

router.post('/initialize', async (req, res) => {
  try {
    const { licenseId } = scopeFor(req);
    res.json(await etims.initializeDevice(req.db, { licenseId }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not initialize eTIMS device.' });
  }
});

router.post('/submit/:saleId', async (req, res) => {
  try {
    const scope = scopeFor(req);
    res.json(await etims.submitSale(req.db, { ...scope, saleId: req.params.saleId }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not submit the invoice to eTIMS.', code: error.code });
  }
});

module.exports = router;
