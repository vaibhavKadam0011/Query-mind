const express = require('express');
const authController = require('../controllers/auth.controller');
const requireAuthentication = require('../middleware/authentication');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.post('/register', asyncHandler(authController.register));
router.post('/login', asyncHandler(authController.login));
router.post('/verify-email', asyncHandler(authController.verifyEmail));
router.post('/resend-verification', asyncHandler(authController.resendVerification));
router.get('/google/url', asyncHandler(authController.googleUrl));
router.get('/google/callback', asyncHandler(authController.googleCallback));
router.post('/logout', asyncHandler(authController.logout));
router.get('/me', requireAuthentication, asyncHandler(authController.me));
router.patch('/profile', requireAuthentication, asyncHandler(authController.updateProfile));

module.exports = router;
