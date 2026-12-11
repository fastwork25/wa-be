import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JwtPayload, AuthUser } from '../types';
import { supabaseAdmin } from '../config/supabase';

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/**
 * Middleware: Verify JWT and attach user + permissions to req.user
 */
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized. Token tidak ditemukan.',
      });
    }

    const token = authHeader.split(' ')[1];

    // Verify JWT
    const secret = process.env.JWT_SECRET || 'fallback-secret-change-me';
    let decoded: JwtPayload;

    try {
      decoded = jwt.verify(token, secret) as JwtPayload;
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Token tidak valid atau sudah expired.',
      });
    }

    // Optional: double check user still exists & active in database
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, avatar_url, is_active')
      .eq('id', decoded.sub)
      .single();

    if (error || !profile || !profile.is_active) {
      return res.status(401).json({
        success: false,
        message: 'User tidak ditemukan atau tidak aktif.',
      });
    }

    req.user = {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url,
      roles: decoded.roles || [],
      permissions: decoded.permissions || [],
    };

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada autentikasi.',
    });
  }
};

/**
 * Middleware factory: Check if user has at least one of the required permissions
 * Usage: requirePermission('campaign.create', 'campaign.view')
 */
export const requirePermission = (...requiredPermissions: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const userPermissions = req.user.permissions || [];

    // Super Admin shortcut (has all permissions)
    if (userPermissions.includes('*') || userPermissions.includes('super_admin')) {
      return next();
    }

    const hasPermission = requiredPermissions.some((perm) =>
      userPermissions.includes(perm)
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Anda tidak memiliki permission untuk aksi ini.',
        required: requiredPermissions,
      });
    }

    next();
  };
};

/**
 * Middleware: Only allow Super Admin
 */
export const requireSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const isSuperAdmin =
    req.user.roles.includes('Super Admin') ||
    req.user.permissions.includes('*') ||
    req.user.permissions.includes('role.manage');

  if (!isSuperAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Hanya Super Admin yang diizinkan.',
    });
  }

  next();
};
