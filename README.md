# WA Dashboard Backend
# supabase pwd: P2GR9wb8jJfkI63z

Backend untuk WhatsApp Business Dashboard  
**Stack:** Express.js + TypeScript + Supabase + Dynamic RBAC

## Fitur yang sudah ada (Phase 1)

- Authentication (Login / Register / Me / Logout)
- JWT based auth
- Dynamic Role & Permission (RBAC)
- Middleware `authenticate` + `requirePermission`
- CRUD Role + Assign Permission
- Assign Role ke User
- List Users + Roles

## Struktur Folder

```
src/
├── config/          # Supabase client
├── controllers/     # Auth & Role controllers
├── middleware/      # Auth & Permission middleware
├── routes/          # Route definitions
├── services/        # Business logic
├── types/           # TypeScript interfaces
├── app.ts           # Express app
└── index.ts         # Entry point

sql/
└── 001_schema_and_seed.sql   # Schema + seed roles & permissions
```

## Setup

1. **Copy environment**
   ```bash
   cp .env.example .env
   ```
   Isi `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `JWT_SECRET`.

2. **Jalankan SQL di Supabase**
   - Buka Supabase Dashboard → SQL Editor
   - Copy-paste isi file `sql/001_schema_and_seed.sql`
   - Run

3. **Install & Run**
   ```bash
   npm install
   npm run dev
   ```

   Server akan jalan di `http://localhost:4000`

## Endpoint yang tersedia

### Auth
| Method | Endpoint | Keterangan | Auth |
|--------|----------|----------|------|
| POST | `/api/auth/login` | Login | Public |
| POST | `/api/auth/register` | Buat user baru | `user.manage` |
| GET | `/api/auth/me` | Profile + permissions | Required |
| POST | `/api/auth/logout` | Logout | Required |
### Roles & Permissions
| Method | Endpoint | Keterangan | Permission |
|--------|----------|----------|----------|
| GET | `/api/roles` | List semua role | `role.manage` / `user.manage` |
| GET | `/api/roles/permissions` | List semua permission | `role.manage` |
| GET | `/api/roles/:id` | Detail role + permissions | `role.manage` |
| POST | `/api/roles` | Buat role baru | `role.manage` |
| PUT | `/api/roles/:id` | Update role | `role.manage` |
| DELETE | `/api/roles/:id` | Hapus role | `role.manage` |
| POST | `/api/roles/assign` | Assign role ke user | `user.manage` |
| GET | `/api/roles/users/list` | List users + roles | `user.manage` |

## Cara Assign Super Admin ke user pertama

Setelah membuat user pertama (lewat Supabase Auth atau register), jalankan SQL ini:

```sql
INSERT INTO public.user_roles (user_id, role_id)
SELECT 'GANTI_DENGAN_USER_UUID', id 
FROM public.roles 
WHERE name = 'Super Admin';
```

## Contoh Request Login

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password123"}'
```

Response:
```json
{
  "success": true,
  "message": "Login berhasil",
  "data": {
    "user": {
      "id": "...",
      "email": "admin@example.com",
      "full_name": "Admin",
      "roles": ["Super Admin"],
      "permissions": ["*", "inbox.view", ...]
    },
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

## Next Steps

- Webhook WhatsApp
- Kirim pesan (proxy ke Cloud API)
- Campaign / Bulk
- Pusher integration
- Contacts & Conversations



# sql BUCKET AVATARS
-- Policy baca publik (biar foto bisa tampil di frontend)
CREATE POLICY "Public read avatars"
ON storage.objects
FOR SELECT
USING (bucket_id = 'avatars');

-- Policy upload
CREATE POLICY "Allow upload avatars"
ON storage.objects
FOR INSERT
WITH CHECK (bucket_id = 'avatars');

-- Policy update (upsert)
CREATE POLICY "Allow update avatars"
ON storage.objects
FOR UPDATE
USING (bucket_id = 'avatars');

-- Policy hapus
CREATE POLICY "Allow delete avatars"
ON storage.objects
FOR DELETE
USING (bucket_id = 'avatars');