-- =====================================================================
-- MediCore HMS — database schema
-- Run this whole file once in Supabase → SQL Editor → New query → Run
-- =====================================================================

-- ---------- Tables ----------------------------------------------------

create table if not exists public.profiles (
  id             uuid primary key references auth.users on delete cascade,
  full_name      text not null default '',
  email          text,
  role           text not null default 'receptionist'
                   check (role in ('admin', 'doctor', 'receptionist')),
  specialization text,
  consultation_fee numeric(10,2) default 500,
  created_at     timestamptz default now()
);

create table if not exists public.patients (
  id           uuid primary key default gen_random_uuid(),
  full_name    text not null,
  dob          date,
  gender       text check (gender in ('Male', 'Female', 'Other')),
  phone        text,
  email        text,
  blood_group  text,
  address      text,
  allergies    text,
  created_by   uuid references public.profiles default auth.uid(),
  created_at   timestamptz default now()
);

create table if not exists public.appointments (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients on delete cascade,
  doctor_id    uuid not null references public.profiles on delete cascade,
  scheduled_at timestamptz not null,
  reason       text,
  status       text not null default 'scheduled'
                 check (status in ('scheduled', 'completed', 'cancelled')),
  notes        text,
  created_at   timestamptz default now()
);

create table if not exists public.prescriptions (
  id             uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments on delete cascade,
  medicine       text not null,
  dosage         text,
  frequency      text,
  duration       text,
  instructions   text,
  created_at     timestamptz default now()
);

create table if not exists public.bills (
  id             uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments on delete cascade,
  consultation   numeric(10,2) not null default 0,
  medicines      numeric(10,2) not null default 0,
  tests          numeric(10,2) not null default 0,
  discount       numeric(10,2) not null default 0,
  amount         numeric(10,2) generated always as
                   (consultation + medicines + tests - discount) stored,
  status         text not null default 'unpaid' check (status in ('unpaid', 'paid')),
  payment_method text,
  paid_at        timestamptz,
  created_at     timestamptz default now()
);

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  title      text not null,
  message    text,
  link       text,
  read       boolean not null default false,
  created_at timestamptz default now()
);

create index if not exists idx_appt_doctor   on public.appointments (doctor_id, scheduled_at);
create index if not exists idx_appt_patient  on public.appointments (patient_id);
create index if not exists idx_rx_appt       on public.prescriptions (appointment_id);
create index if not exists idx_bills_appt    on public.bills (appointment_id);
create index if not exists idx_notif_user    on public.notifications (user_id, created_at desc);

-- ---------- Helper: current user's role -------------------------------

create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ---------- Auto-create a profile on signup ---------------------------
-- The very first user to sign up becomes admin; others use the role
-- they picked on the signup form (doctor / receptionist).

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  wanted text := coalesce(new.raw_user_meta_data->>'role', 'receptionist');
begin
  if not exists (select 1 from public.profiles) then
    wanted := 'admin';
  elsif wanted not in ('doctor', 'receptionist') then
    wanted := 'receptionist';
  end if;

  insert into public.profiles (id, full_name, email, role, specialization)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    wanted,
    new.raw_user_meta_data->>'specialization'
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Real-time notifications (fired by the database) ----------

create or replace function public.notify_on_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p_name text;
begin
  select full_name into p_name from public.patients where id = new.patient_id;

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, title, message, link)
    values (
      new.doctor_id,
      'New appointment booked',
      p_name || ' · ' || to_char(new.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM'),
      '/appointments'
    );
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status = 'cancelled' then
    insert into public.notifications (user_id, title, message, link)
    values (new.doctor_id, 'Appointment cancelled', p_name, '/appointments');
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_appointment on public.appointments;
create trigger trg_notify_appointment
  after insert or update on public.appointments
  for each row execute function public.notify_on_appointment();

create or replace function public.notify_on_bill_paid()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and old.status = 'unpaid' then
    insert into public.notifications (user_id, title, message, link)
    select id, 'Payment received', '₹' || new.amount || ' collected', '/billing'
    from public.profiles where role = 'admin';
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_bill on public.bills;
create trigger trg_notify_bill
  after update on public.bills
  for each row execute function public.notify_on_bill_paid();

-- ---------- Row Level Security ----------------------------------------

alter table public.profiles      enable row level security;
alter table public.patients      enable row level security;
alter table public.appointments  enable row level security;
alter table public.prescriptions enable row level security;
alter table public.bills         enable row level security;
alter table public.notifications enable row level security;

-- profiles
drop policy if exists "profiles read"        on public.profiles;
drop policy if exists "profiles update self" on public.profiles;
drop policy if exists "profiles admin"       on public.profiles;
create policy "profiles read"        on public.profiles for select to authenticated using (true);
create policy "profiles update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = public.current_role_name());
create policy "profiles admin"       on public.profiles for update to authenticated
  using (public.current_role_name() = 'admin');

-- patients: everyone signed in can read; admin + receptionist register; admin deletes
drop policy if exists "patients read"   on public.patients;
drop policy if exists "patients write"  on public.patients;
drop policy if exists "patients update" on public.patients;
drop policy if exists "patients delete" on public.patients;
create policy "patients read"   on public.patients for select to authenticated using (true);
create policy "patients write"  on public.patients for insert to authenticated
  with check (public.current_role_name() in ('admin', 'receptionist'));
create policy "patients update" on public.patients for update to authenticated
  using (public.current_role_name() in ('admin', 'receptionist'));
create policy "patients delete" on public.patients for delete to authenticated
  using (public.current_role_name() = 'admin');

-- appointments: everyone reads; admin/reception book; doctors update their own
drop policy if exists "appt read"   on public.appointments;
drop policy if exists "appt insert" on public.appointments;
drop policy if exists "appt update" on public.appointments;
drop policy if exists "appt delete" on public.appointments;
create policy "appt read"   on public.appointments for select to authenticated using (true);
create policy "appt insert" on public.appointments for insert to authenticated
  with check (public.current_role_name() in ('admin', 'receptionist'));
create policy "appt update" on public.appointments for update to authenticated
  using (public.current_role_name() in ('admin', 'receptionist') or doctor_id = auth.uid());
create policy "appt delete" on public.appointments for delete to authenticated
  using (public.current_role_name() = 'admin');

-- prescriptions: everyone reads; only doctors (own appointments) and admin write
drop policy if exists "rx read"  on public.prescriptions;
drop policy if exists "rx write" on public.prescriptions;
create policy "rx read"  on public.prescriptions for select to authenticated using (true);
create policy "rx write" on public.prescriptions for all to authenticated
  using (
    public.current_role_name() = 'admin'
    or exists (select 1 from public.appointments a where a.id = appointment_id and a.doctor_id = auth.uid())
  )
  with check (
    public.current_role_name() = 'admin'
    or exists (select 1 from public.appointments a where a.id = appointment_id and a.doctor_id = auth.uid())
  );

-- bills: admin + reception manage
drop policy if exists "bills read"  on public.bills;
drop policy if exists "bills write" on public.bills;
create policy "bills read"  on public.bills for select to authenticated using (true);
create policy "bills write" on public.bills for all to authenticated
  using (public.current_role_name() in ('admin', 'receptionist'))
  with check (public.current_role_name() in ('admin', 'receptionist'));

-- notifications: only your own
drop policy if exists "notif own" on public.notifications;
create policy "notif own" on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Enable Realtime on notifications --------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'appointments'
  ) then
    alter publication supabase_realtime add table public.appointments;
  end if;
end $$;
