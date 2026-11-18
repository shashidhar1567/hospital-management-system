"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarPlus,
  CalendarDays,
  Check,
  X,
  Pill,
  Receipt,
  Loader2,
  Stethoscope,
  Clock,
  Search,
} from "lucide-react";
import { useAuth, can } from "@/components/auth-provider";
import { Avatar, EmptyState, Field, Modal, PageHeader, StatusBadge, TableSkeleton, Tabs } from "@/components/ui";
import type { Appointment, AppointmentStatus, Patient, Profile } from "@/lib/types";
import { cn, fmtTime } from "@/lib/utils";

type Filter = "upcoming" | "today" | AppointmentStatus | "all";

const SLOTS = Array.from({ length: 17 }, (_, i) => {
  const h = 9 + Math.floor(i / 2);
  const m = i % 2 ? "30" : "00";
  return `${String(h).padStart(2, "0")}:${m}`;
});

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <Appointments />
    </Suspense>
  );
}

function Appointments() {
  const { supabase, profile } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [q, setQ] = useState("");
  const [bookOpen, setBookOpen] = useState(params.get("new") === "1");
  const [completing, setCompleting] = useState<Appointment | null>(null);

  // Open the booking modal when arriving via ?new=1 (e.g. from the dashboard)
  useEffect(() => {
    if (params.get("new") === "1") setBookOpen(true);
  }, [params]);

  const load = useCallback(async () => {
    if (!profile) return;
    let query = supabase
      .from("appointments")
      .select("*, patient:patients(id, full_name, phone, gender), doctor:profiles(id, full_name, specialization, consultation_fee)")
      .order("scheduled_at", { ascending: true });
    if (profile.role === "doctor") query = query.eq("doctor_id", profile.id);
    const { data } = await query;
    setAppts((data as Appointment[]) ?? []);
    setLoading(false);
  }, [supabase, profile]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("appointments-page")
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, load]);

  const filtered = useMemo(() => {
    const now = new Date();
    const today = now.toDateString();
    const s = q.trim().toLowerCase();
    return appts
      .filter((a) => {
        const d = new Date(a.scheduled_at);
        if (filter === "upcoming") return a.status === "scheduled" && d >= new Date(now.toDateString());
        if (filter === "today") return d.toDateString() === today;
        if (filter === "all") return true;
        return a.status === filter;
      })
      .filter(
        (a) =>
          !s ||
          a.patient?.full_name.toLowerCase().includes(s) ||
          a.doctor?.full_name.toLowerCase().includes(s) ||
          a.reason?.toLowerCase().includes(s)
      )
      .sort((a, b) =>
        filter === "completed" || filter === "cancelled" || filter === "all"
          ? +new Date(b.scheduled_at) - +new Date(a.scheduled_at)
          : +new Date(a.scheduled_at) - +new Date(b.scheduled_at)
      );
  }, [appts, filter, q]);

  const grouped = useMemo(() => {
    const m = new Map<string, Appointment[]>();
    filtered.forEach((a) => {
      const key = new Date(a.scheduled_at).toDateString();
      m.set(key, [...(m.get(key) ?? []), a]);
    });
    return [...m.entries()];
  }, [filtered]);

  const counts = useMemo(() => {
    const today = new Date().toDateString();
    const start = new Date(new Date().toDateString());
    return {
      upcoming: appts.filter((a) => a.status === "scheduled" && new Date(a.scheduled_at) >= start).length,
      today: appts.filter((a) => new Date(a.scheduled_at).toDateString() === today).length,
      completed: appts.filter((a) => a.status === "completed").length,
      cancelled: appts.filter((a) => a.status === "cancelled").length,
      all: appts.length,
    };
  }, [appts]);

  const setStatus = async (a: Appointment, status: AppointmentStatus, notes?: string) => {
    const { error } = await supabase
      .from("appointments")
      .update({ status, ...(notes !== undefined ? { notes } : {}) })
      .eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success(`Appointment ${status}`);
    setAppts((prev) => prev.map((x) => (x.id === a.id ? { ...x, status, notes: notes ?? x.notes } : x)));
  };

  const closeBooking = () => {
    setBookOpen(false);
    if (params.get("new")) router.replace("/appointments");
  };

  const dayLabel = (key: string) => {
    const d = new Date(key);
    const t = new Date();
    const tm = new Date();
    tm.setDate(t.getDate() + 1);
    if (d.toDateString() === t.toDateString()) return "Today";
    if (d.toDateString() === tm.toDateString()) return "Tomorrow";
    return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  };

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle={profile?.role === "doctor" ? "Your consultations" : "Schedule and manage doctor appointments"}
        actions={
          can.book(profile) && (
            <button onClick={() => setBookOpen(true)} className="btn-primary">
              <CalendarPlus className="h-4 w-4" /> Book appointment
            </button>
          )
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="overflow-x-auto">
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { value: "upcoming", label: "Upcoming", count: counts.upcoming },
              { value: "today", label: "Today", count: counts.today },
              { value: "completed", label: "Completed", count: counts.completed },
              { value: "cancelled", label: "Cancelled", count: counts.cancelled },
              { value: "all", label: "All", count: counts.all },
            ]}
          />
        </div>
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" placeholder="Search patient, doctor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="card"><TableSkeleton /></div>
      ) : grouped.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarDays}
            title="No appointments here"
            text="Appointments matching this filter will show up here."
            action={can.book(profile) && <button onClick={() => setBookOpen(true)} className="btn-primary"><CalendarPlus className="h-4 w-4" /> Book one now</button>}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([day, list]) => (
            <section key={day} className="animate-slide-up">
              <h3 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold text-slate-700">
                {dayLabel(day)}
                <span className="rounded-md bg-slate-200/70 px-1.5 text-[11px] font-medium text-slate-500">{list.length}</span>
              </h3>
              <div className="card divide-y divide-slate-100">
                {list.map((a) => (
                  <div key={a.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/60 md:flex-row md:items-center">
                    <div className="flex items-center gap-4 md:w-[45%]">
                      <div className="flex w-24 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-ink">
                        <Clock className="h-4 w-4 text-brand-500" />
                        {fmtTime(a.scheduled_at)}
                      </div>
                      <Avatar name={a.patient?.full_name ?? "?"} size="sm" />
                      <div className="min-w-0">
                        <Link href={`/patients/${a.patient_id}`} className="block truncate font-medium text-ink hover:text-brand-700">
                          {a.patient?.full_name}
                        </Link>
                        <p className="truncate text-xs text-slate-500">{a.reason || "General consultation"}</p>
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-slate-600">
                      <Stethoscope className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">
                        Dr. {a.doctor?.full_name} <span className="text-slate-400">· {a.doctor?.specialization}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status} />
                      {a.status === "scheduled" && (
                        <>
                          {profile?.role !== "receptionist" && (
                            <button onClick={() => setCompleting(a)} className="btn-secondary btn-sm" title="Mark completed">
                              <Check className="h-3.5 w-3.5 text-emerald-600" /> Complete
                            </button>
                          )}
                          <button onClick={() => setStatus(a, "cancelled")} className="btn-ghost btn-sm h-8 w-8 px-0 text-rose-500" title="Cancel">
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      {a.status === "completed" && (
                        <>
                          {can.prescribe(profile) && (
                            <Link href={`/prescriptions?appt=${a.id}`} className="btn-secondary btn-sm">
                              <Pill className="h-3.5 w-3.5 text-violet-600" /> Prescribe
                            </Link>
                          )}
                          {can.bill(profile) && (
                            <Link href={`/billing?appt=${a.id}`} className="btn-secondary btn-sm">
                              <Receipt className="h-3.5 w-3.5 text-emerald-600" /> Bill
                            </Link>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal open={bookOpen} onClose={closeBooking} title="Book appointment" description="The doctor is notified instantly." size="lg">
        <BookingForm
          defaultPatient={params.get("patient") ?? ""}
          onCancel={closeBooking}
          onDone={() => {
            closeBooking();
            load();
          }}
        />
      </Modal>

      <Modal open={!!completing} onClose={() => setCompleting(null)} title="Complete consultation" description={completing?.patient?.full_name}>
        {completing && (
          <CompleteForm
            appt={completing}
            onCancel={() => setCompleting(null)}
            onDone={async (notes) => {
              await setStatus(completing, "completed", notes);
              setCompleting(null);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function CompleteForm({ appt, onDone, onCancel }: { appt: Appointment; onDone: (n: string) => Promise<void>; onCancel: () => void }) {
  const [notes, setNotes] = useState(appt.notes ?? "");
  const [saving, setSaving] = useState(false);
  return (
    <div className="space-y-4">
      <Field label="Consultation notes / diagnosis">
        <textarea className="input min-h-[120px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Symptoms, diagnosis, advice…" autoFocus />
      </Field>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button
          className="btn-primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await onDone(notes);
            setSaving(false);
          }}
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Mark completed
        </button>
      </div>
    </div>
  );
}

function BookingForm({ defaultPatient, onDone, onCancel }: { defaultPatient: string; onDone: () => void; onCancel: () => void }) {
  const { supabase } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Profile[]>([]);
  const [taken, setTaken] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    patient_id: defaultPatient,
    doctor_id: "",
    // after 5 PM, default to tomorrow since today's slots are over
    date: (() => {
      const d = new Date();
      if (d.getHours() >= 17) d.setDate(d.getDate() + 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    })(),
    time: "",
    reason: "",
  });

  useEffect(() => {
    Promise.all([
      supabase.from("patients").select("id, full_name, phone").order("full_name"),
      supabase.from("profiles").select("*").eq("role", "doctor").order("full_name"),
    ]).then(([p, d]) => {
      setPatients((p.data as Patient[]) ?? []);
      setDoctors((d.data as Profile[]) ?? []);
    });
  }, [supabase]);

  // Load already-booked slots for this doctor+date to prevent double booking
  useEffect(() => {
    if (!f.doctor_id || !f.date) return;
    const start = new Date(`${f.date}T00:00`);
    const end = new Date(`${f.date}T23:59`);
    supabase
      .from("appointments")
      .select("scheduled_at")
      .eq("doctor_id", f.doctor_id)
      .neq("status", "cancelled")
      .gte("scheduled_at", start.toISOString())
      .lte("scheduled_at", end.toISOString())
      .then(({ data }) =>
        setTaken(
          (data ?? []).map((r) => {
            const d = new Date(r.scheduled_at);
            return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
          })
        )
      );
  }, [supabase, f.doctor_id, f.date]);

  const isPast = (slot: string) => new Date(`${f.date}T${slot}`) < new Date();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.patient_id || !f.doctor_id || !f.time) return toast.error("Choose a patient, doctor and time slot");
    setSaving(true);
    const { error } = await supabase.from("appointments").insert({
      patient_id: f.patient_id,
      doctor_id: f.doctor_id,
      scheduled_at: new Date(`${f.date}T${f.time}`).toISOString(),
      reason: f.reason || null,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Appointment booked — doctor notified");
    onDone();
  };

  const doctor = doctors.find((d) => d.id === f.doctor_id);

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Patient *">
          <select className="input" value={f.patient_id} onChange={(e) => setF({ ...f, patient_id: e.target.value })} required>
            <option value="">Select patient</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name} {p.phone ? `· ${p.phone}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date *">
          <input
            type="date"
            className="input"
            value={f.date}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setF({ ...f, date: e.target.value, time: "" })}
            required
          />
        </Field>
      </div>

      <div>
        <span className="label">Doctor *</span>
        {doctors.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
            No doctors yet. Ask a doctor to sign up and pick the &quot;doctor&quot; role.
          </p>
        ) : (
          <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
            {doctors.map((d) => (
              <button
                type="button"
                key={d.id}
                onClick={() => setF({ ...f, doctor_id: d.id, time: "" })}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition",
                  f.doctor_id === d.id ? "border-brand-500 bg-brand-50/60 ring-4 ring-brand-500/10" : "border-slate-200 hover:border-slate-300"
                )}
              >
                <Avatar name={d.full_name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">Dr. {d.full_name}</p>
                  <p className="truncate text-xs text-slate-500">{d.specialization || "General"}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {doctor && (
        <div>
          <span className="label">
            Time slot * <span className="font-normal text-slate-400">— greyed slots are taken</span>
          </span>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {SLOTS.map((s) => {
              const disabled = taken.includes(s) || isPast(s);
              return (
                <button
                  type="button"
                  key={s}
                  disabled={disabled}
                  onClick={() => setF({ ...f, time: s })}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-medium tabular-nums transition",
                    f.time === s
                      ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                      : disabled
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 line-through"
                        : "border-slate-200 text-slate-700 hover:border-brand-400 hover:text-brand-700"
                  )}
                >
                  {fmtTime(`2000-01-01T${s}`)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Field label="Reason for visit">
        <input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Fever and headache" />
      </Field>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Confirm booking
        </button>
      </div>
    </form>
  );
}
