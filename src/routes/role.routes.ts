import { Router } from 'express';
import * as roleController from '../controllers/role.controller';
import { authenticate, requirePermission } from '../middleware/auth';

const router = Router();

// Semua route di bawah ini wajib login
router.use(authenticate);

// Lihat roles & permissions
router.get(
  '/',
  requirePermission('role.manage', 'user.manage'),
  roleController.getRoles
);

router.get(
  '/permissions',
  requirePermission('role.manage'),
  roleController.getPermissions
);

// List users + roles (HARUS sebelum /:id)
router.get(
  '/users/list',
  requirePermission('user.manage'),
  roleController.getUsers
);

// Assign role ke user
router.post(
  '/assign',
  requirePermission('user.manage', 'role.manage'),
  roleController.assignRoles
);

// Detail role by ID
router.get(
  '/:id',
  requirePermission('role.manage'),
  roleController.getRole
);

// Create / Update / Delete role
router.post(
  '/',
  requirePermission('role.manage'),
  roleController.createRole
);

router.put(
  '/:id',
  requirePermission('role.manage'),
  roleController.updateRole
);

router.delete(
  '/:id',
  requirePermission('role.manage'),
  roleController.deleteRole
);

export default router;
