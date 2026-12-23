const express = require('express');
const controller = require('../controllers/organization.controller');
const requireAuthentication = require('../middleware/authentication');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuthentication);
router.get('/', asyncHandler(controller.listOrganizations));
router.post('/', asyncHandler(controller.createOrganization));
router.post('/:organizationId/members', asyncHandler(controller.addMember));

module.exports = router;
