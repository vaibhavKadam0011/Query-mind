const express = require('express');
const controller = require('../controllers/aiSettings.controller');
const requireAuthentication = require('../middleware/authentication');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuthentication);

router.get('/', asyncHandler(controller.getSettings));
router.put('/', asyncHandler(controller.updateSettings));
router.delete('/key', asyncHandler(controller.forgetKey));

module.exports = router;
