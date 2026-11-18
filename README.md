# 🏥 MediCore — Hospital Management System

A full-stack hospital management system built with **Next.js 16**, **Supabase** (PostgreSQL + Auth + Realtime) and **Tailwind CSS**, deployed on **Vercel**.

![Dashboard](docs/dashboard.png)

## ✨ Features

| Module | What it does |
|---|---|
| 🔐 **Authentication** | Email/password sign-in & sign-up with role-based access (**Admin**, **Doctor**, **Receptionist**). The first account becomes Admin. |
| 👥 **Patient registration** | Register/edit patients with demographics, blood group and allergies; search & filter; full patient profile with history. |
| 📅 **Appointment scheduling** | Book a doctor using a visual time-slot picker; booked slots are blocked so nobody can double-book. Complete with consultation notes, or cancel. |
| 💊 **Prescription management** | Doctors add medicines (dosage, frequency, duration, instructions) to completed consultations, then print a formatted ℞ slip. |
| 🧾 **Billing** | Itemised invoices (consultation, medicines, tests, discount), payment recording (UPI/Card/Cash) and printable invoices. |
| 📊 **Reports** | Dashboard with KPIs, appointment & revenue trend, status breakdown, doctor workload and CSV export. |
| 🔔 **Real-time notifications** | Database triggers create notifications that are pushed live over Supabase Realtime. Doctors get a toast and a bell badge the moment they are booked. |

## 📸 Screenshots

| Login | Booking with slot picker |
|---|---|
| ![Login](docs/login.png) | ![Booking](docs/appointments_book.png) |

## 🗄️ Database design

```
auth.users ─1:1─ profiles (role: admin | doctor | receptionist)
                     │
patients ─1:N─ appointments ─N:1─ profiles (doctor)
                     │
                     ├─1:N─ prescriptions
                     └─1:N─ bills
profiles ─1:N─ notifications
```

All foreign keys use `ON DELETE CASCADE`. Row Level Security is enabled on every table, and the policies enforce roles inside the database itself, not just in the UI. Triggers handle automatic profile creation and notifications.

## 🚀 Run locally

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL + anon key
npm run dev                  # http://localhost:3000
```

### Supabase setup (one time)
1. Create a free project at [supabase.com](https://supabase.com).
2. In the **SQL Editor**, paste all of `supabase/schema.sql` and click **Run**.
3. Under **Authentication → Sign In / Providers → Email**, turn **off** "Confirm email" for easy demo sign-ups (optional).
4. Under **Project Settings → API**, copy the **Project URL** and **anon public key** into `.env.local`.

### Demo flow
1. Sign up as the first user. This account becomes **Admin**.
2. In another browser or incognito window, sign up as a **Doctor** (with a specialization).
3. As Admin: register a patient, then book an appointment with that doctor. The doctor's bell lights up instantly.
4. As Doctor: complete the appointment, then add a prescription and print it.
5. As Admin: create an invoice, record the payment, and check the Dashboard.

## ☁️ Deploy to Vercel
1. Push this repo to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New → Project**, import the repo, and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as environment variables, then **Deploy**.
3. In Supabase, go to **Authentication → URL Configuration** and set the **Site URL** to your `https://<app>.vercel.app` URL.

## 🧱 Tech stack
Next.js 16 (App Router, TypeScript) · Supabase (Postgres, Auth, Realtime, RLS) · Tailwind CSS v4 · Recharts · Lucide icons · Sonner toasts

## 📁 Structure
```
app/
  login/                 sign in / sign up
  (app)/dashboard        KPIs, charts, reports
  (app)/patients         list + [id] profile
  (app)/appointments     scheduling
  (app)/prescriptions    ℞ writer + print
  (app)/billing          invoices + payments
components/              UI kit, shell, notifications
lib/                     supabase clients, types, utils
proxy.ts                 auth guard (Next 16 "proxy", formerly middleware)
supabase/schema.sql      tables, relationships, RLS, triggers, realtime
```
