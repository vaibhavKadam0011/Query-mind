const express = require('express');
const controller = require('../controllers/connection.controller');
const requireAuthentication = require('../middleware/authentication');
const { requireMembership } = require('../utils/organizations');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuthentication, requireMembership);

router.get('/saved', asyncHandler(controller.listSavedConnections));
router.post('/saved/:savedConnectionId/connect', asyncHandler(controller.connectSavedDatabase));
router.patch('/saved/:savedConnectionId/credentials', asyncHandler(controller.rotateCredentials));
router.post('/saved/:savedConnectionId/health', asyncHandler(controller.checkHealth));
router.delete('/saved/:savedConnectionId', asyncHandler(controller.deleteSavedConnection));
router.post('/', asyncHandler(controller.connectDatabase));
router.delete('/session/:connectionId', asyncHandler(controller.disconnectDatabase));

module.exports = router;
