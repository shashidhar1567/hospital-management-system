-- Removes everything created by seed-demo.sql.
-- Your staff accounts and any patients you added yourself are untouched.
delete from public.notifications where message like '%[demo]%';
delete from public.patients where email like '%@demo.medicore.in';  -- cascades to appointments, prescriptions, bills
