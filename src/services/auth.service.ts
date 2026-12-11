import jwt from 'jsonwebtoken';
import { supabaseAdmin } from '../config/supabase';
import { AuthUser, JwtPayload } from '../types';

/**
 * Get all roles + permissions for a user
 */
export async function getUserRolesAndPermissions(userId: string): Promise<{
  roles: string[];
  permissions: string[];
}> {
  // Get roles of user
  const { data: userRoles, error: roleError } = await supabaseAdmin
    .from('user_roles')
    .select(`
      role_id,
      roles (
        id,
        name
      )
    `)
    .eq('user_id', userId);

  if (roleError) {
    console.error('Error fetching user roles:', roleError);
    return { roles: [], permissions: [] };
  }

  const roles: string[] = [];
  const roleIds: string[] = [];

  (userRoles || []).forEach((ur: any) => {
    if (ur.roles?.name) {
      roles.push(ur.roles.name);
      roleIds.push(ur.role_id);
    }
  });

  if (roleIds.length === 0) {
    return { roles: [], permissions: [] };
  }

  // Get permissions from those roles
  const { data: rolePermissions, error: permError } = await supabaseAdmin
    .from('role_permissions')
    .select(`
      permission_id,
      permissions (
        key
      )
    `)
    .in('role_id', roleIds);

  if (permError) {
    console.error('Error fetching permissions:', permError);
    return { roles, permissions: [] };
  }

  const permissionsSet = new Set<string>();

  (rolePermissions || []).forEach((rp: any) => {
    if (rp.permissions?.key) {
      permissionsSet.add(rp.permissions.key);
    }
  });

  // If user has Super Admin role, give wildcard
  if (roles.includes('Super Admin')) {
    permissionsSet.add('*');
  }

  return {
    roles,
    permissions: Array.from(permissionsSet),
  };
}

/**
 * Generate JWT for the user
 */
export function generateToken(user: AuthUser): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    roles: user.roles,
    permissions: user.permissions,
  };

  const secret = process.env.JWT_SECRET || 'fallback-secret-change-me';
  const expiresIn = process.env.JWT_EXPIRES_IN || '1d';

  return jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions);
}

/**
 * Login with email + password via Supabase Auth
 */
export async function loginWithEmail(email: string, password: string) {
  // Sign in with Supabase
  const { data: authData, error: authError } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    throw new Error(authError?.message || 'Email atau password salah');
  }

  const userId = authData.user.id;

  // Get profile
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

// console.log('=== DEBUG LOGIN ===');
// console.log('User ID:', userId);
// console.log('Profile data:', profile);
// console.log('Profile error:', profileError);
// console.log('===================');    

  if (profileError || !profile) {
    throw new Error('Profil user tidak ditemukan');
  }

  if (!profile.is_active) {
    throw new Error('Akun Anda telah dinonaktifkan');
  }

  // Get roles & permissions
  const { roles, permissions } = await getUserRolesAndPermissions(userId);

  const authUser: AuthUser = {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
    roles,
    permissions,
  };

  const token = generateToken(authUser);

  return {
    user: authUser,
    access_token: token,
    // We can also return supabase session if needed later
    supabase_access_token: authData.session?.access_token,
    expires_at: authData.session?.expires_at,
  };
}

/**
 * Register new user (only Super Admin should call this, or open registration)
 */
export async function registerUser(
  email: string,
  password: string,
  fullName?: string
) {
  // Create user in Supabase Auth
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // auto confirm for now
    user_metadata: {
      full_name: fullName || null,
    },
  });

  if (authError || !authData.user) {
    throw new Error(authError?.message || 'Gagal membuat user');
  }

  const userId = authData.user.id;

  // Create profile (trigger should also do this, but we ensure it)
  const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
    id: userId,
    email,
    full_name: fullName || null,
    is_active: true,
  });

  if (profileError) {
    console.error('Error creating profile:', profileError);
  }

  // By default assign "Agent" role (you can change this)
  const { data: agentRole } = await supabaseAdmin
    .from('roles')
    .select('id')
    .eq('name', 'Agent')
    .single();

  if (agentRole) {
    await supabaseAdmin.from('user_roles').insert({
      user_id: userId,
      role_id: agentRole.id,
    });
  }

  return {
    id: userId,
    email,
    full_name: fullName || null,
  };
}

/**
 * Get current user profile + permissions
 */
export async function getMe(userId: string) {
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw new Error('User tidak ditemukan');
  }

  const { roles, permissions } = await getUserRolesAndPermissions(userId);

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
    is_active: profile.is_active,
    roles,
    permissions,
    created_at: profile.created_at,
  };
}

/**
 * Update profile (full_name)
 */
export async function updateProfile(userId: string, fullName: string) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({
      full_name: fullName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal update profile');
  }

  return data;
}

/**
 * Change password
 * Requires current password verification via signIn
 */
export async function changePassword(
  userId: string,
  email: string,
  currentPassword: string,
  newPassword: string
) {
  // Verify current password
  const { error: signInError } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password: currentPassword,
  });

  if (signInError) {
    throw new Error('Password saat ini salah');
  }

  // Update password using admin API
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (error) {
    throw new Error(error.message || 'Gagal mengubah password');
  }

  return true;
}

/**
 * Request password reset email
 */
export async function forgotPassword(email: string, redirectTo: string) {
  // Use anon key client for resetPasswordForEmail (recommended by Supabase)
  const { createClient } = await import('@supabase/supabase-js');
  const supabaseUrl = process.env.SUPABASE_URL!;
  const anonKey = process.env.SUPABASE_ANON_KEY!;

  if (!anonKey) {
    throw new Error('SUPABASE_ANON_KEY belum diset');
  }

  const supabase = createClient(supabaseUrl, anonKey);

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  });

  if (error) {
    // Jangan bocorkan apakah email ada atau tidak (security)
    console.error('Forgot password error:', error.message);
  }

  // Selalu return success biar tidak bisa di-enumerate email
  return true;
}

/**
 * Reset password using recovery access token from email link
 */
export async function resetPasswordWithToken(accessToken: string, newPassword: string) {
  const { createClient } = await import('@supabase/supabase-js');
  const supabaseUrl = process.env.SUPABASE_URL!;
  const anonKey = process.env.SUPABASE_ANON_KEY!;

  const supabase = createClient(supabaseUrl, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  // Set session from recovery token then update password
  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);

  if (userError || !userData.user) {
    throw new Error('Link reset tidak valid atau sudah expired');
  }

  // Update via admin (lebih reliable di backend)
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userData.user.id, {
    password: newPassword,
  });

  if (error) {
    throw new Error(error.message || 'Gagal reset password');
  }

  return true;
}

/**
 * Upload avatar to Supabase Storage and update profile
 */
export async function uploadAvatar(userId: string, fileBuffer: Buffer, mimeType: string, originalName: string) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowed.includes(mimeType)) {
    throw new Error('Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.');
  }

  // Max 2MB
  if (fileBuffer.length > 2 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 2MB');
  }

  const ext = mimeType.split('/')[1] === 'jpeg' ? 'jpg' : mimeType.split('/')[1];
  const filePath = `${userId}/avatar.${ext}`;

  // Ensure bucket exists is manual step; upload
  const { error: uploadError } = await supabaseAdmin.storage
    .from('avatars')
    .upload(filePath, fileBuffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (uploadError) {
    console.error('Upload error:', uploadError);
    throw new Error(uploadError.message || 'Gagal upload avatar');
  }

  // Get public URL
  const { data: urlData } = supabaseAdmin.storage.from('avatars').getPublicUrl(filePath);
  const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

  // Update profile
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({
      avatar_url: publicUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal update avatar_url');
  }

  return data;
}

/**
 * Remove avatar
 */
export async function removeAvatar(userId: string) {
  // List files in user folder
  const { data: files } = await supabaseAdmin.storage.from('avatars').list(userId);

  if (files && files.length > 0) {
    const paths = files.map((f) => `${userId}/${f.name}`);
    await supabaseAdmin.storage.from('avatars').remove(paths);
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({
      avatar_url: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}
