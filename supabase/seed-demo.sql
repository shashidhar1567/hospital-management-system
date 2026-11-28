-- =====================================================================
-- MediCore HMS — demo data seed
-- Run in Supabase → SQL Editor → New query → Run  (after schema.sql)
--
-- • Uses your EXISTING staff accounts (profiles). It does not create or
--   change any users or roles.
-- • Creates ~45 demo patients plus appointments for the last 35 days and
--   the next 7 days, prescriptions, and bills (mostly paid, some unpaid).
-- • Dates are relative to "now", so re-run it any time to refresh the
--   dashboard. Each run first removes the previous demo data.
-- • Demo patients all have an email ending in @demo.medicore.in.
--   Real patients you add yourself are never touched.
-- • To remove all demo data, run supabase/seed-demo-cleanup.sql.
-- =====================================================================

do $$
declare
  doctors      uuid[];
  doctor_fees  numeric[];
  pats         uuid[];
  n_doc        int;
  n_pat        int;
  d            int;
  i            int;
  k            int;
  per_day      int;
  day_ist      date;
  today_ist    date := (now() at time zone 'Asia/Kolkata')::date;
  slot_ts      timestamptz;
  doc_idx      int;
  appt_id      uuid;
  appt_status  text;
  r            float;
  med_cost     numeric;
  test_cost    numeric;
  disc         numeric;
  bill_paid    boolean;

  first_m  text[] := array['Aarav','Vihaan','Arjun','Rohan','Karthik','Rahul','Aditya','Sai','Manoj','Suresh',
                           'Ravi','Venkat','Prakash','Naveen','Kiran','Harish','Abhishek','Deepak','Ganesh','Mahesh'];
  first_f  text[] := array['Ananya','Diya','Priya','Sneha','Kavya','Lakshmi','Meera','Pooja','Divya','Shreya',
                           'Swathi','Nandini','Bhavana','Keerthi','Anjali','Revathi','Sowmya','Harini','Pavani','Radha'];
  last_n   text[] := array['Reddy','Rao','Sharma','Iyer','Nair','Kumar','Patel','Gupta','Naidu','Menon',
                           'Shetty','Verma','Pillai','Joshi','Chowdary','Varma','Krishnan','Hegde','Desai','Bhat'];
  cities   text[] := array['Hyderabad','Bengaluru','Chennai','Secunderabad','Vijayawada','Warangal','Mysuru','Pune'];
  bloods   text[] := array['O+','O+','O+','B+','B+','A+','A+','AB+','O-','B-','A-'];
  allergy  text[] := array[null,null,null,null,null,'Penicillin','Dust','Peanuts','Sulfa drugs','Pollen','Latex'];
  reasons  text[] := array['General consultation','Follow-up visit','Fever and cold','Chest pain','Back pain',
                           'Knee pain','Tooth ache','Routine check-up','High blood pressure','Diabetes review',
                           'Headache','Skin rash','Shortness of breath','Joint stiffness','Post-surgery review',
                           'Dental cleaning','ECG review','Fracture follow-up'];
  meds     text[] := array['Paracetamol 650mg','Amoxicillin 500mg','Azithromycin 500mg','Pantoprazole 40mg',
                           'Cetirizine 10mg','Ibuprofen 400mg','Metformin 500mg','Amlodipine 5mg',
                           'Atorvastatin 10mg','Vitamin D3 60K','Calcium + D3','Diclofenac gel',
                           'Chlorhexidine mouthwash','Aceclofenac 100mg','Telmisartan 40mg','ORS sachet'];
  freqs    text[] := array['1-0-1','1-1-1','0-0-1','1-0-0','SOS','Once weekly'];
  durs     text[] := array['3 days','5 days','7 days','10 days','2 weeks','1 month'];
  instr    text[] := array['After food','Before food','With warm water','Avoid driving','Apply twice daily',null];
  methods  text[] := array['UPI','UPI','UPI','Cash','Cash','Card'];
  pid      uuid;
  g        text;
  fname    text;
  lname    text;
begin
  perform setseed(0.42);

  -- ---------- 0. Clear the previous demo run ---------------------------
  -- (cascades to appointments → prescriptions, bills)
  delete from public.notifications
   where message like '%[demo]%';
  delete from public.patients
   where email like '%@demo.medicore.in';

  -- ---------- 1. Doctors (existing accounts only) ----------------------
  select array_agg(id order by created_at), array_agg(coalesce(consultation_fee, 500) order by created_at)
    into doctors, doctor_fees
    from public.profiles where role = 'doctor';

  if doctors is null then
    raise exception 'No doctor profiles found. Sign up at least one Doctor account first, then re-run.';
  end if;
  n_doc := array_length(doctors, 1);

  -- ---------- 2. Patients ----------------------------------------------
  -- created_at spread over the last ~4 months; ~10 of them this month.
  for i in 1..45 loop
    if random() < 0.5 then
      g := 'Male';   fname := first_m[1 + floor(random() * array_length(first_m, 1))::int];
    else
      g := 'Female'; fname := first_f[1 + floor(random() * array_length(first_f, 1))::int];
    end if;
    lname := last_n[1 + floor(random() * array_length(last_n, 1))::int];

    insert into public.patients (full_name, dob, gender, phone, email, blood_group, address, allergies, created_by, created_at)
    values (
      fname || ' ' || lname,
      (today_ist - ((5 + floor(random() * 70))::int * 365 + floor(random() * 365)::int)),
      g,
      '+91 ' || (6 + floor(random() * 4))::int::text || lpad(floor(random() * 1000000000)::bigint::text, 9, '0'),
      lower(fname) || '.' || lower(lname) || i || '@demo.medicore.in',
      bloods[1 + floor(random() * array_length(bloods, 1))::int],
      (1 + floor(random() * 300))::int || ', ' ||
        (array['MG Road','Jubilee Hills','Banjara Hills','Madhapur','Kondapur','Indiranagar','Anna Nagar','Gachibowli'])[1 + floor(random() * 8)::int]
        || ', ' || cities[1 + floor(random() * array_length(cities, 1))::int],
      allergy[1 + floor(random() * array_length(allergy, 1))::int],
      null,
      case when i <= 10
           then now() - (random() * extract(day from now() - date_trunc('month', now()))) * interval '1 day'
           else now() - (30 + random() * 95) * interval '1 day'
      end
    )
    returning id into pid;
    pats := array_append(pats, pid);
  end loop;
  n_pat := array_length(pats, 1);

  -- ---------- 3. Appointments, prescriptions, bills --------------------
  -- Don't spam doctors' notification bells with hundreds of demo bookings.
  alter table public.appointments disable trigger trg_notify_appointment;

  for d in -35..7 loop
    day_ist := today_ist + d;
    per_day := case extract(isodow from day_ist)
                 when 7 then 2 + floor(random() * 2)::int     -- Sunday: light
                 when 6 then 5 + floor(random() * 3)::int     -- Saturday
                 else        7 + floor(random() * 5)::int     -- weekdays
               end;
    if d > 0 then per_day := greatest(2, per_day - 3); end if;  -- future: partially booked

    for k in 1..per_day loop
      doc_idx := 1 + floor(random() * n_doc)::int;
      -- 15-min slot between 09:00 and 17:45 IST; unique per doctor+time not enforced
      -- in schema, so spread doctors across slots
      slot_ts := ((day_ist + time '09:00' + ((k - 1) * 45 + floor(random() * 3) * 15) * interval '1 minute')
                  at time zone 'Asia/Kolkata');
      if slot_ts > ((day_ist + time '17:45') at time zone 'Asia/Kolkata') then
        slot_ts := ((day_ist + time '09:00' + floor(random() * 36) * interval '15 minutes') at time zone 'Asia/Kolkata');
      end if;

      r := random();
      if slot_ts < now() - interval '30 minutes' then
        appt_status := case when r < 0.88 then 'completed' else 'cancelled' end;
      else
        appt_status := case when r < 0.94 then 'scheduled' else 'cancelled' end;
      end if;

      insert into public.appointments (patient_id, doctor_id, scheduled_at, reason, status, notes, created_at)
      values (
        -- patients 1–10 are "new this month", so they only have visits this month
        case when day_ist >= date_trunc('month', today_ist)::date + 2
             then pats[1 + floor(random() * n_pat)::int]
             else pats[11 + floor(random() * (n_pat - 10))::int]
        end,
        doctors[doc_idx],
        slot_ts,
        reasons[1 + floor(random() * array_length(reasons, 1))::int],
        appt_status,
        case when appt_status = 'completed'
             then (array['Vitals normal. Advised rest and fluids.','Reviewed reports, continue medication.',
                         'Mild inflammation, prescribed anti-inflammatories.','BP slightly elevated, monitor at home.',
                         'Improvement noted since last visit.','X-ray advised, review in 1 week.'])[1 + floor(random() * 6)::int]
        end,
        slot_ts - (1 + random() * 72) * interval '1 hour'
      )
      returning id into appt_id;

      if appt_status = 'completed' then
        -- prescriptions (1–3 meds), for most completed visits
        if random() < 0.85 then
          for i in 1..(1 + floor(random() * 3)::int) loop
            insert into public.prescriptions (appointment_id, medicine, dosage, frequency, duration, instructions, created_at)
            values (
              appt_id,
              meds[1 + floor(random() * array_length(meds, 1))::int],
              (array['1 tablet','1 tablet','2 tablets','5 ml','Apply thin layer','1 sachet'])[1 + floor(random() * 6)::int],
              freqs[1 + floor(random() * array_length(freqs, 1))::int],
              durs[1 + floor(random() * array_length(durs, 1))::int],
              instr[1 + floor(random() * array_length(instr, 1))::int],
              slot_ts + interval '20 minutes'
            );
          end loop;
        end if;

        -- bill
        med_cost  := case when random() < 0.7 then round((100 + random() * 900) / 10) * 10 else 0 end;
        test_cost := case when random() < 0.35 then (array[300, 450, 600, 800, 1200, 1500])[1 + floor(random() * 6)::int] else 0 end;
        disc      := case when random() < 0.15 then (array[50, 100, 150, 200])[1 + floor(random() * 4)::int] else 0 end;
        -- older bills are almost all paid; recent ones are more often still pending
        bill_paid := random() < case when slot_ts < now() - interval '3 days' then 0.92 else 0.6 end;

        insert into public.bills (appointment_id, consultation, medicines, tests, discount, status, payment_method, paid_at, created_at)
        values (
          appt_id,
          doctor_fees[doc_idx],
          med_cost,
          test_cost,
          disc,
          case when bill_paid then 'paid' else 'unpaid' end,
          case when bill_paid then methods[1 + floor(random() * array_length(methods, 1))::int] end,
          case when bill_paid then least(now(), slot_ts + (40 + random() * 60) * interval '1 minute') end,
          least(now(), slot_ts + interval '35 minutes')
        );
      end if;
    end loop;
  end loop;

  alter table public.appointments enable trigger trg_notify_appointment;

  -- Patients shouldn't be registered after their first visit.
  update public.patients p
     set created_at = least(p.created_at, f.first_visit - interval '2 hours')
    from (select patient_id, min(scheduled_at) as first_visit
            from public.appointments group by patient_id) f
   where f.patient_id = p.id
     and p.email like '%@demo.medicore.in';

  -- ---------- 4. A few unread notifications so the bell isn't empty ----
  insert into public.notifications (user_id, title, message, link, created_at)
  select a.doctor_id,
         'New appointment booked',
         p.full_name || ' · ' || to_char(a.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || ' [demo]',
         '/appointments',
         now() - (row_number() over ()) * interval '25 minutes'
    from public.appointments a
    join public.patients p on p.id = a.patient_id
   where a.status = 'scheduled' and a.scheduled_at > now()
     and p.email like '%@demo.medicore.in'
   order by a.scheduled_at
   limit 6;

  raise notice 'Demo data loaded: % patients, % appointments, % prescriptions, % bills',
    (select count(*) from public.patients where email like '%@demo.medicore.in'),
    (select count(*) from public.appointments a join public.patients p on p.id = a.patient_id where p.email like '%@demo.medicore.in'),
    (select count(*) from public.prescriptions rx join public.appointments a on a.id = rx.appointment_id
       join public.patients p on p.id = a.patient_id where p.email like '%@demo.medicore.in'),
    (select count(*) from public.bills b join public.appointments a on a.id = b.appointment_id
       join public.patients p on p.id = a.patient_id where p.email like '%@demo.medicore.in');
end $$;
