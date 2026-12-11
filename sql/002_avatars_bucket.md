# Setup Supabase Storage — Bucket `avatars`

1. Buka Supabase Dashboard → **Storage**
2. Klik **New bucket**
3. Name: `avatars`
4. Centang **Public bucket** (supaya URL avatar bisa diakses frontend)
5. Create

Optional — Policy (kalau bucket private, lebih ribet; public lebih simple untuk avatar):

Jika public sudah dicentang, tidak perlu policy tambahan untuk read.

Untuk upload kita pakai **service_role** dari backend, jadi bypass RLS storage.
