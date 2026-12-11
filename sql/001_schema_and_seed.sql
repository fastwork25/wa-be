-- =====================================================
-- WA Dashboard - Schema + Seed (Auth + Dynamic RBAC)
-- Jalankan ini di Supabase SQL Editor
-- =====================================================

-- 1. Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Roles
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  description TEXT,
  group_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Role ↔ Permissions (many-to-many)
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id UUID REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- 5. User ↔ Roles (many-to-many)
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id UUID REFERENCES public.roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON public.role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_permissions_key ON public.permissions(key);

-- =====================================================
-- Trigger: Auto create profile when user signs up
-- =====================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NULL)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =====================================================
-- SEED: Permissions
-- =====================================================
INSERT INTO public.permissions (key, description, group_name) VALUES
  -- Inbox
  ('inbox.view', 'Melihat inbox & conversation', 'Inbox'),
  ('inbox.reply', 'Membalas pesan', 'Inbox'),
  ('inbox.assign', 'Assign conversation ke agent', 'Inbox'),
  ('inbox.close', 'Menutup / reopen conversation', 'Inbox'),

  -- Campaign
  ('campaign.view', 'Melihat daftar campaign', 'Campaign'),
  ('campaign.create', 'Membuat & menjalankan campaign', 'Campaign'),
  ('campaign.edit', 'Mengedit campaign', 'Campaign'),
  ('campaign.delete', 'Menghapus campaign', 'Campaign'),

  -- Template
  ('template.view', 'Melihat template', 'Template'),
  ('template.manage', 'Kelola template message', 'Template'),

  -- Contact
  ('contact.view', 'Melihat kontak', 'Contact'),
  ('contact.manage', 'CRUD kontak & label', 'Contact'),

  -- User & Role
  ('user.view', 'Melihat daftar user', 'User'),
  ('user.manage', 'Invite & kelola user', 'User'),
  ('role.manage', 'Buat/edit role & permission', 'Role'),

  -- Settings & Analytics
  ('settings.api', 'Lihat & ubah konfigurasi API WhatsApp', 'Settings'),
  ('settings.general', 'Pengaturan umum', 'Settings'),
  ('analytics.view', 'Melihat laporan & analytics', 'Analytics')
ON CONFLICT (key) DO NOTHING;

-- =====================================================
-- SEED: Default Roles
-- =====================================================
INSERT INTO public.roles (name, description, is_system) VALUES
  ('Super Admin', 'Full access ke semua fitur', true),
  ('Admin', 'Akses hampir penuh kecuali beberapa setting sensitif', true),
  ('Agent', 'Hanya inbox dan balas chat', true),
  ('Marketing', 'Campaign, template, dan analytics', true),
  ('Viewer', 'Read-only', true)
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- Assign permissions to roles
-- =====================================================

-- Super Admin → semua permission
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'Super Admin'
ON CONFLICT DO NOTHING;

-- Admin
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'Admin'
  AND p.key NOT IN ('settings.api')  -- contoh: Admin tidak boleh ubah API token
ON CONFLICT DO NOTHING;

-- Agent
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key IN (
  'inbox.view', 'inbox.reply', 'inbox.assign', 'inbox.close',
  'contact.view'
)
WHERE r.name = 'Agent'
ON CONFLICT DO NOTHING;

-- Marketing
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key IN (
  'campaign.view', 'campaign.create', 'campaign.edit', 'campaign.delete',
  'template.view', 'template.manage',
  'contact.view', 'contact.manage',
  'analytics.view'
)
WHERE r.name = 'Marketing'
ON CONFLICT DO NOTHING;

-- Viewer
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key IN (
  'inbox.view', 'campaign.view', 'template.view',
  'contact.view', 'analytics.view', 'user.view'
)
WHERE r.name = 'Viewer'
ON CONFLICT DO NOTHING;

-- =====================================================
-- Selesai
-- =====================================================
-- Setelah ini:
-- 1. Buat user pertama lewat Supabase Auth (atau register)
-- 2. Assign role Super Admin ke user tersebut lewat SQL:
--
-- INSERT INTO public.user_roles (user_id, role_id)
-- SELECT 'USER_UUID_DISINI', id FROM public.roles WHERE name = 'Super Admin';
