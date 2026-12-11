-- =====================================================================
-- Admin UPZ Desa: akun dibuat oleh admin kecamatan, tiap akun hanya
-- dapat mengelola UPZ desa miliknya sendiri.
--
-- Jalankan SEKALI di Supabase SQL Editor (aman dijalankan ulang).
-- Prasyarat: tabel upz_desa, upz_desa_perhimpunan, upz_desa_pendistribusian
-- sudah ada (dari setup-upz-desa-supabase.sql dan
-- setup-upz-desa-pendistribusian-supabase.sql).
--
-- Yang dibuat:
--   1. tabel  upz_desa_admin        : penghubung akun login -> desa
--   2. fungsi is_admin_kec(), boleh_kelola_desa()   : dipakai kebijakan RLS
--   3. kebijakan RLS tambahan (bersifat menambah; kebijakan admin kecamatan
--      yang sudah ada TIDAK diubah)
--   4. trigger yang mengunci nama desa/kecamatan/kabupaten dari admin desa
--   5. fungsi RPC khusus admin kecamatan:
--        admin_desa_daftar, admin_desa_buat, admin_desa_tautkan,
--        admin_desa_reset_password, admin_desa_hapus
-- =====================================================================

-- UUID akun admin kecamatan (sama dengan konstanta ADMIN di app.js).
-- Jika UUID admin berubah, ubah di fungsi is_admin_kec() di bawah.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Fungsi bantu
-- ---------------------------------------------------------------------
create or replace function public.is_admin_kec()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select auth.uid() = '09a92d1b-8f35-4459-95e7-cf54a202296b'::uuid;
$$;

-- ---------------------------------------------------------------------
-- 2. Tabel penghubung akun -> desa
--    Tipe kolom upz_desa_id mengikuti tipe upz_desa.id yang sudah ada.
-- ---------------------------------------------------------------------
do $$
declare
  tipe text;
begin
  select format_type(a.atttypid, a.atttypmod) into tipe
  from pg_attribute a
  where a.attrelid = 'public.upz_desa'::regclass
    and a.attname = 'id' and not a.attisdropped;
  if tipe is null then
    raise exception 'Tabel public.upz_desa belum ada. Jalankan setup-upz-desa-supabase.sql dulu.';
  end if;

  execute format($f$
    create table if not exists public.upz_desa_admin (
      user_id     uuid primary key references auth.users(id) on delete cascade,
      upz_desa_id %s not null references public.upz_desa(id) on delete cascade,
      email       text not null,
      dibuat      timestamptz not null default now()
    )$f$, tipe);
end $$;

create index if not exists upz_desa_admin_desa_idx on public.upz_desa_admin (upz_desa_id);

create or replace function public.boleh_kelola_desa(p_desa text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.upz_desa_admin a
    where a.user_id = auth.uid() and a.upz_desa_id::text = p_desa
  );
$$;

revoke all on function public.is_admin_kec() from public;
revoke all on function public.boleh_kelola_desa(text) from public;
grant execute on function public.is_admin_kec() to anon, authenticated;
grant execute on function public.boleh_kelola_desa(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. RLS
-- ---------------------------------------------------------------------
alter table public.upz_desa_admin enable row level security;

drop policy if exists "uda_baca_sendiri"    on public.upz_desa_admin;
drop policy if exists "uda_kec_kelola"      on public.upz_desa_admin;

-- admin desa hanya melihat barisnya sendiri (untuk mengetahui desanya)
create policy "uda_baca_sendiri" on public.upz_desa_admin
  for select to authenticated
  using (user_id = auth.uid());

-- admin kecamatan melihat/mengubah semuanya
create policy "uda_kec_kelola" on public.upz_desa_admin
  for all to authenticated
  using (public.is_admin_kec())
  with check (public.is_admin_kec());

grant select on public.upz_desa_admin to authenticated;
grant insert, update, delete on public.upz_desa_admin to authenticated;

-- upz_desa: admin desa membaca dan mengubah HANYA baris desanya
drop policy if exists "ud_admin_desa_baca"  on public.upz_desa;
drop policy if exists "ud_admin_desa_ubah"  on public.upz_desa;

create policy "ud_admin_desa_baca" on public.upz_desa
  for select to authenticated
  using (public.boleh_kelola_desa(id::text));

create policy "ud_admin_desa_ubah" on public.upz_desa
  for update to authenticated
  using (public.boleh_kelola_desa(id::text))
  with check (public.boleh_kelola_desa(id::text));

grant select, update on public.upz_desa to authenticated;

-- perhimpunan dan pendistribusian: admin desa mengelola baris desanya saja
drop policy if exists "udph_admin_desa" on public.upz_desa_perhimpunan;
create policy "udph_admin_desa" on public.upz_desa_perhimpunan
  for all to authenticated
  using (public.boleh_kelola_desa(upz_desa_id::text))
  with check (public.boleh_kelola_desa(upz_desa_id::text));

grant select, insert, update, delete on public.upz_desa_perhimpunan to authenticated;

do $$
begin
  if to_regclass('public.upz_desa_pendistribusian') is not null then
    drop policy if exists "udpd_admin_desa" on public.upz_desa_pendistribusian;
    create policy "udpd_admin_desa" on public.upz_desa_pendistribusian
      for all to authenticated
      using (public.boleh_kelola_desa(upz_desa_id::text))
      with check (public.boleh_kelola_desa(upz_desa_id::text));
    grant select, insert, update, delete on public.upz_desa_pendistribusian to authenticated;
  else
    raise notice 'Tabel upz_desa_pendistribusian belum ada; jalankan setup-upz-desa-pendistribusian-supabase.sql lalu jalankan skrip ini lagi.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Admin desa tidak boleh mengganti identitas wilayah desanya
--    (nama desa, kecamatan, kabupaten) maupun id. Admin kecamatan bebas.
--    Perubahan dari SQL Editor / service_role (auth.uid() null) juga bebas.
-- ---------------------------------------------------------------------
create or replace function public.upz_desa_batasi_admin_desa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin_kec() then
    new.id        := old.id;
    new.nama_desa := old.nama_desa;
    new.kecamatan := old.kecamatan;
    new.kabupaten := old.kabupaten;
  end if;
  return new;
end;
$$;

drop trigger if exists upz_desa_batasi_admin_desa on public.upz_desa;
create trigger upz_desa_batasi_admin_desa
  before update on public.upz_desa
  for each row execute function public.upz_desa_batasi_admin_desa();

-- ---------------------------------------------------------------------
-- 5. RPC khusus admin kecamatan
-- ---------------------------------------------------------------------
create or replace function public.admin_desa_daftar()
returns table (
  user_id uuid, email text, upz_desa_id text, nama_desa text,
  dibuat timestamptz, login_terakhir timestamptz
)
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_admin_kec() then
    raise exception 'Akses ditolak: hanya admin kecamatan.' using errcode = '42501';
  end if;
  return query
    select a.user_id, a.email, a.upz_desa_id::text, d.nama_desa, a.dibuat, u.last_sign_in_at
    from public.upz_desa_admin a
    join public.upz_desa d on d.id = a.upz_desa_id
    left join auth.users u on u.id = a.user_id
    order by d.nama_desa, a.email;
end;
$$;

-- Membuat akun login baru (email sudah terkonfirmasi) dan menautkannya ke desa.
create or replace function public.admin_desa_buat(p_email text, p_password text, p_desa_id text)
returns uuid
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid   uuid := gen_random_uuid();
  kol     text;
  ada_pid boolean;
begin
  if not public.is_admin_kec() then
    raise exception 'Akses ditolak: hanya admin kecamatan.' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Format email tidak valid.';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter.';
  end if;
  if not exists (select 1 from public.upz_desa where id::text = p_desa_id) then
    raise exception 'UPZ Desa tidak ditemukan.';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Nama pengguna sudah dipakai. Gunakan "tautkan akun yang sudah ada" bila akun dibuat lewat dashboard Supabase.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  -- GoTrue gagal membaca kolom token bila NULL; isi string kosong pada kolom yang ada.
  for kol in
    select column_name from information_schema.columns
    where table_schema = 'auth' and table_name = 'users'
      and column_name in ('confirmation_token','recovery_token','email_change_token_new',
                          'email_change','email_change_token_current','phone_change',
                          'phone_change_token','reauthentication_token')
  loop
    execute format('update auth.users set %I = coalesce(%I, %L) where id = $1', kol, kol, '') using v_uid;
  end loop;

  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider_id') into ada_pid;
  if ada_pid then
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text,
            jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_uid::text, v_uid,
            jsonb_build_object('sub', v_uid::text, 'email', v_email),
            'email', now(), now(), now());
  end if;

  insert into public.upz_desa_admin (user_id, upz_desa_id, email)
  select v_uid, d.id, v_email from public.upz_desa d where d.id::text = p_desa_id;

  return v_uid;
end;
$$;

-- Menautkan akun yang SUDAH ada di Supabase Auth (mis. dibuat lewat dashboard).
create or replace function public.admin_desa_tautkan(p_email text, p_desa_id text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid   uuid;
begin
  if not public.is_admin_kec() then
    raise exception 'Akses ditolak: hanya admin kecamatan.' using errcode = '42501';
  end if;
  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is null then
    raise exception 'Email tidak ditemukan di Supabase Auth.';
  end if;
  if v_uid = '09a92d1b-8f35-4459-95e7-cf54a202296b'::uuid then
    raise exception 'Akun admin kecamatan tidak dapat dijadikan admin desa.';
  end if;
  if exists (select 1 from public.upz_desa_admin where user_id = v_uid) then
    raise exception 'Akun ini sudah menjadi admin desa.';
  end if;
  if not exists (select 1 from public.upz_desa where id::text = p_desa_id) then
    raise exception 'UPZ Desa tidak ditemukan.';
  end if;
  insert into public.upz_desa_admin (user_id, upz_desa_id, email)
  select v_uid, d.id, v_email from public.upz_desa d where d.id::text = p_desa_id;
  return v_uid;
end;
$$;

create or replace function public.admin_desa_reset_password(p_user_id uuid, p_password text)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin_kec() then
    raise exception 'Akses ditolak: hanya admin kecamatan.' using errcode = '42501';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Kata sandi minimal 8 karakter.';
  end if;
  -- hanya akun admin desa; akun lain (termasuk admin kecamatan) tidak tersentuh
  if not exists (select 1 from public.upz_desa_admin where user_id = p_user_id) then
    raise exception 'Akun admin desa tidak ditemukan.';
  end if;
  update auth.users
     set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
   where id = p_user_id;
  -- paksa keluar dari sesi yang sedang aktif
  delete from auth.refresh_tokens where user_id = p_user_id::text;
end;
$$;

-- Menghapus akun admin desa (akun login ikut terhapus).
create or replace function public.admin_desa_hapus(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin_kec() then
    raise exception 'Akses ditolak: hanya admin kecamatan.' using errcode = '42501';
  end if;
  if p_user_id = '09a92d1b-8f35-4459-95e7-cf54a202296b'::uuid
     or not exists (select 1 from public.upz_desa_admin where user_id = p_user_id) then
    raise exception 'Akun admin desa tidak ditemukan.';
  end if;
  delete from auth.users where id = p_user_id;  -- baris upz_desa_admin ikut terhapus (cascade)
end;
$$;

revoke all on function public.admin_desa_daftar()                       from public, anon;
revoke all on function public.admin_desa_buat(text, text, text)         from public, anon;
revoke all on function public.admin_desa_tautkan(text, text)            from public, anon;
revoke all on function public.admin_desa_reset_password(uuid, text)     from public, anon;
revoke all on function public.admin_desa_hapus(uuid)                    from public, anon;
grant execute on function public.admin_desa_daftar()                    to authenticated;
grant execute on function public.admin_desa_buat(text, text, text)      to authenticated;
grant execute on function public.admin_desa_tautkan(text, text)         to authenticated;
grant execute on function public.admin_desa_reset_password(uuid, text)  to authenticated;
grant execute on function public.admin_desa_hapus(uuid)                 to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- Pemeriksaan (opsional): lihat kebijakan yang berlaku pada tabel desa.
--   select tablename, policyname, cmd, roles, qual
--   from pg_policies
--   where tablename in ('upz_desa','upz_desa_perhimpunan','upz_desa_pendistribusian','upz_desa_admin')
--   order by tablename, policyname;
-- Kebijakan SELECT lama yang bersifat publik (using true) tetap berlaku:
-- halaman publik memang menampilkan data desa. Kebijakan di atas hanya
-- MENAMBAH hak tulis terbatas untuk admin desa.
-- ---------------------------------------------------------------------
