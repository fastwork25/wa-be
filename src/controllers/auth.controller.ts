import { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from '../services/auth.service';

const loginSchema = z.object({
  email: z.string().email('Email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

const registerSchema = z.object({
  email: z.string().email('Email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
  full_name: z.string().optional(),
});

export const login = async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;
    const result = await authService.loginWithEmail(email, password);

    return res.json({
      success: true,
      message: 'Login berhasil',
      data: result,
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(401).json({
      success: false,
      message: error.message || 'Login gagal',
    });
  }
};

export const register = async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password, full_name } = parsed.data;
    const user = await authService.registerUser(email, password, full_name);

    return res.status(201).json({
      success: true,
      message: 'User berhasil dibuat',
      data: user,
    });
  } catch (error: any) {
    console.error('Register error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal membuat user',
    });
  }
};

export const me = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const profile = await authService.getMe(req.user.id);

    return res.json({
      success: true,
      data: profile,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal mengambil data user',
    });
  }
};

export const logout = async (_req: Request, res: Response) => {
  // Karena kita pakai JWT stateless, logout cukup di frontend (hapus token).
  // Kalau mau blacklist token, bisa ditambahkan di sini.
  return res.json({
    success: true,
    message: 'Logout berhasil',
  });
};

const updateProfileSchema = z.object({
  full_name: z.string().min(1, 'Nama tidak boleh kosong').max(100),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Password saat ini wajib diisi'),
  new_password: z.string().min(6, 'Password baru minimal 6 karakter'),
});

export const updateProfile = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const profile = await authService.updateProfile(req.user.id, parsed.data.full_name);

    return res.json({
      success: true,
      message: 'Profile berhasil diupdate',
      data: profile,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal update profile',
    });
  }
};

export const changePassword = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { current_password, new_password } = parsed.data;

    await authService.changePassword(
      req.user.id,
      req.user.email,
      current_password,
      new_password
    );

    return res.json({
      success: true,
      message: 'Password berhasil diubah',
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal mengubah password',
    });
  }
};

const forgotPasswordSchema = z.object({
  email: z.string().email('Email tidak valid'),
});

const resetPasswordSchema = z.object({
  access_token: z.string().min(1, 'Token wajib ada'),
  new_password: z.string().min(6, 'Password minimal 6 karakter'),
});

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const redirectTo = `${frontendUrl}/reset-password`;

    await authService.forgotPassword(parsed.data.email, redirectTo);

    return res.json({
      success: true,
      message: 'Jika email terdaftar, link reset password telah dikirim. Cek inbox / spam.',
    });
  } catch (error: any) {
    console.error('Forgot password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memproses permintaan reset password',
    });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    await authService.resetPasswordWithToken(
      parsed.data.access_token,
      parsed.data.new_password
    );

    return res.json({
      success: true,
      message: 'Password berhasil direset. Silakan login dengan password baru.',
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal reset password',
    });
  }
};

export const uploadAvatar = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const file = (req as any).file;
    if (!file) {
      return res.status(400).json({
        success: false,
        message: 'File avatar wajib diupload',
      });
    }

    const profile = await authService.uploadAvatar(
      req.user.id,
      file.buffer,
      file.mimetype,
      file.originalname
    );

    return res.json({
      success: true,
      message: 'Avatar berhasil diupload',
      data: profile,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal upload avatar',
    });
  }
};

export const removeAvatar = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const profile = await authService.removeAvatar(req.user.id);

    return res.json({
      success: true,
      message: 'Avatar berhasil dihapus',
      data: profile,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Gagal hapus avatar',
    });
  }
};
