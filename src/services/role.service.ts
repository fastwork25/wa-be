import { supabaseAdmin } from '../config/supabase';
import { CreateRoleBody, UpdateRoleBody } from '../types';

/**
 * Get all roles
 */
export async function getAllRoles() {
  const { data, error } = await supabaseAdmin
    .from('roles')
    .select('*')
    .order('name');

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Get single role with its permissions
 */
export async function getRoleById(roleId: string) {
  const { data: role, error } = await supabaseAdmin
    .from('roles')
    .select('*')
    .eq('id', roleId)
    .single();

  if (error || !role) throw new Error('Role tidak ditemukan');

  const { data: rolePerms } = await supabaseAdmin
    .from('role_permissions')
    .select(`
      permission_id,
      permissions (
        id,
        key,
        description,
        group_name
      )
    `)
    .eq('role_id', roleId);

  const permissions = (rolePerms || []).map((rp: any) => rp.permissions).filter(Boolean);

  return {
    ...role,
    permissions,
  };
}

/**
 * Get all available permissions
 */
export async function getAllPermissions() {
  const { data, error } = await supabaseAdmin
    .from('permissions')
    .select('*')
    .order('group_name, key');

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Create new role + assign permissions
 */
export async function createRole(payload: CreateRoleBody) {
  const { name, description, permission_keys = [] } = payload;

  // Check if name already exists
  const { data: existing } = await supabaseAdmin
    .from('roles')
    .select('id')
    .eq('name', name)
    .single();

  if (existing) {
    throw new Error('Nama role sudah digunakan');
  }

  const { data: role, error } = await supabaseAdmin
    .from('roles')
    .insert({
      name,
      description: description || null,
      is_system: false,
    })
    .select()
    .single();

  if (error || !role) throw new Error(error?.message || 'Gagal membuat role');

  // Assign permissions if provided
  if (permission_keys.length > 0) {
    await assignPermissionsToRole(role.id, permission_keys);
  }

  return getRoleById(role.id);
}

/**
 * Update role (name, description, permissions)
 */
export async function updateRole(roleId: string, payload: UpdateRoleBody) {
  const { name, description, permission_keys } = payload;

  // Check role exists
  const { data: existingRole } = await supabaseAdmin
    .from('roles')
    .select('*')
    .eq('id', roleId)
    .single();

  if (!existingRole) throw new Error('Role tidak ditemukan');

  if (existingRole.is_system && name && name !== existingRole.name) {
    throw new Error('Nama role system tidak boleh diubah');
  }

  // Update basic info
  const updateData: any = {};
  if (name) updateData.name = name;
  if (description !== undefined) updateData.description = description;

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabaseAdmin
      .from('roles')
      .update(updateData)
      .eq('id', roleId);

    if (error) throw new Error(error.message);
  }

  // Update permissions if provided
  if (permission_keys !== undefined) {
    // Delete old permissions
    await supabaseAdmin.from('role_permissions').delete().eq('role_id', roleId);

    // Insert new ones
    if (permission_keys.length > 0) {
      await assignPermissionsToRole(roleId, permission_keys);
    }
  }

  return getRoleById(roleId);
}

/**
 * Delete role (cannot delete system roles)
 */
export async function deleteRole(roleId: string) {
  const { data: role } = await supabaseAdmin
    .from('roles')
    .select('*')
    .eq('id', roleId)
    .single();

  if (!role) throw new Error('Role tidak ditemukan');
  if (role.is_system) throw new Error('Role system tidak boleh dihapus');

  // Remove from user_roles first
  await supabaseAdmin.from('user_roles').delete().eq('role_id', roleId);

  // Remove permissions
  await supabaseAdmin.from('role_permissions').delete().eq('role_id', roleId);

  // Delete role
  const { error } = await supabaseAdmin.from('roles').delete().eq('id', roleId);
  if (error) throw new Error(error.message);

  return true;
}

/**
 * Assign permissions to a role by permission keys
 */
async function assignPermissionsToRole(roleId: string, permissionKeys: string[]) {
  // Get permission IDs from keys
  const { data: perms, error } = await supabaseAdmin
    .from('permissions')
    .select('id, key')
    .in('key', permissionKeys);

  if (error) throw new Error(error.message);

  if (!perms || perms.length === 0) return;

  const inserts = perms.map((p) => ({
    role_id: roleId,
    permission_id: p.id,
  }));

  const { error: insertError } = await supabaseAdmin
    .from('role_permissions')
    .insert(inserts);

  if (insertError) throw new Error(insertError.message);
}

/**
 * Assign roles to a user
 */
export async function assignRolesToUser(userId: string, roleIds: string[]) {
  // Remove existing roles
  await supabaseAdmin.from('user_roles').delete().eq('user_id', userId);

  if (roleIds.length === 0) return true;

  const inserts = roleIds.map((roleId) => ({
    user_id: userId,
    role_id: roleId,
  }));

  const { error } = await supabaseAdmin.from('user_roles').insert(inserts);
  if (error) throw new Error(error.message);

  return true;
}

/**
 * Get users with their roles
 */
export async function getUsersWithRoles() {
  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, avatar_url, is_active, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  // Get all user_roles
  const { data: userRoles } = await supabaseAdmin
    .from('user_roles')
    .select(`
      user_id,
      roles (
        id,
        name
      )
    `);

  const roleMap = new Map<string, any[]>();

  (userRoles || []).forEach((ur: any) => {
    if (!roleMap.has(ur.user_id)) {
      roleMap.set(ur.user_id, []);
    }
    if (ur.roles) {
      roleMap.get(ur.user_id)!.push(ur.roles);
    }
  });

  return (profiles || []).map((p) => ({
    ...p,
    roles: roleMap.get(p.id) || [],
  }));
}
