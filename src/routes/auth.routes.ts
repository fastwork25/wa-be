import { Router } from 'express';
import multer from 'multer';
import * as authController from '../controllers/auth.controller';
import { authenticate, requirePermission } from '../middleware/auth';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
});

// Public
router.post('/login', authController.login);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

// Protected
router.get('/me', authenticate, authController.me);
router.post('/logout', authenticate, authController.logout);
router.put('/profile', authenticate, authController.updateProfile);
router.put('/password', authenticate, authController.changePassword);
router.post('/avatar', authenticate, upload.single('avatar'), authController.uploadAvatar);
router.delete('/avatar', authenticate, authController.removeAvatar);

// Register
router.post(
  '/register',
  authenticate,
  requirePermission('user.manage'),
  authController.register
);

export default router;
