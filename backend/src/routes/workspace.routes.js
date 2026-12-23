const express = require('express');
const controller = require('../controllers/workspace.controller');
const requireAuthentication = require('../middleware/authentication');
const { requireMembership } = require('../utils/organizations');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuthentication, requireMembership);

router.get('/history', asyncHandler(controller.listHistory));
router.delete('/history/:historyId', asyncHandler(controller.deleteHistory));
router.get('/saved-questions', asyncHandler(controller.listSavedQuestions));
router.post('/saved-questions', asyncHandler(controller.createSavedQuestion));
router.patch('/saved-questions/:savedQuestionId', asyncHandler(controller.updateSavedQuestion));
router.delete('/saved-questions/:savedQuestionId', asyncHandler(controller.deleteSavedQuestion));

module.exports = router;
