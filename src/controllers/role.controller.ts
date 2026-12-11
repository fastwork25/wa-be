import { Request, Response } from 'express';
import { z } from 'zod';
import * as roleService from '../services/role.service';

const createRoleSchema = z.object({
  name: z.string().min(2, 'Nama role minimal 2 karakter'),
  description: z.string().optional(),
  permission_keys: z.array(z.string()).optional(),
});

const updateRoleSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  permission_keys: z.array(z.string()).optional(),
});

const assignRoleSchema = z.object({
  user_id: z.string().uuid(),
  role_ids: z.array(z.string().uuid()),
});

export const getRoles = async (_req: Request, res: Response) => {
  try {
    const roles = await roleService.getAllRoles();
    return res.json({ success: true, data: roles });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getRole = async (req: Request, res: Response) => {
  try {
    const role = await roleService.getRoleById(req.params.id);
    return res.json({ success: true, data: role });
  } catch (error: any) {
    return res.status(404).json({ success: false, message: error.message });
  }
};

export const getPermissions = async (_req: Request, res: Response) => {
  try {
    const permissions = await roleService.getAllPermissions();
    return res.json({ success: true, data: permissions });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createRole = async (req: Request, res: Response) => {
  try {
    const parsed = createRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const role = await roleService.createRole(parsed.data);
    return res.status(201).json({ success: true, message: 'Role berhasil dibuat', data: role });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const updateRole = async (req: Request, res: Response) => {
  try {
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const role = await roleService.updateRole(req.params.id, parsed.data);
    return res.json({ success: true, message: 'Role berhasil diupdate', data: role });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteRole = async (req: Request, res: Response) => {
  try {
    await roleService.deleteRole(req.params.id);
    return res.json({ success: true, message: 'Role berhasil dihapus' });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const assignRoles = async (req: Request, res: Response) => {
  try {
    const parsed = assignRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    await roleService.assignRolesToUser(parsed.data.user_id, parsed.data.role_ids);
    return res.json({ success: true, message: 'Role berhasil di-assign ke user' });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getUsers = async (_req: Request, res: Response) => {
  try {
    const users = await roleService.getUsersWithRoles();
    return res.json({ success: true, data: users });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
