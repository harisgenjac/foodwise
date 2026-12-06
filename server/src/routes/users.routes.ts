import express from 'express';
import { getUser, updateUser, getStores, getStoreDetails, uploadLogo, removeLogo, changePassword, updateEmailNotifications, updateOrderSettings } from '../controllers/users.controller.js';
import { uploadLogoFile } from '../middleware/upload.middleware.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rateLimit.middleware.js';
import { protectDemoSelf } from '../middleware/demo.middleware.js';

const router = express.Router();

router.get('/me', authenticate, getUser);
router.put('/me', authenticate, updateUser);
// Demo mode: a seeded demo account keeps its password.
router.put('/me/password', authenticate, protectDemoSelf, rateLimiters.password, changePassword);
// Every role, admins included.
router.patch('/me/email-notifications', authenticate, updateEmailNotifications);
// A store's delivery switch, preparation time and pause on new orders.
router.patch('/me/order-settings', authenticate, authorize('STORE'), updateOrderSettings);
router.get('/stores', authenticate, authorize('RESTAURANT'), getStores);
router.get('/stores/:id', authenticate, authorize('STORE', 'RESTAURANT'), getStoreDetails);
router.post('/me/logo', authenticate, authorize('STORE', 'RESTAURANT'), rateLimiters.upload, rateLimiters.demo.upload, uploadLogoFile, uploadLogo);
router.delete('/me/logo', authenticate, authorize('STORE', 'RESTAURANT'), removeLogo);

export default router;