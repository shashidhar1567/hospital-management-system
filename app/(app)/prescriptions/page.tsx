"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Pill, Plus, Trash2, Printer, Loader2, Search, FileText } from "lucide-react";
import { useAuth, can } from "@/components/auth-provider";
import { Avatar, EmptyState, Logo, PageHeader, Skeleton, TableSkeleton } from "@/components/ui";
import type { Appointment, Prescription } from "@/lib/types";
import { cn, fmtDate, fmtDateTime } from "@/lib/utils";

const FREQ = ["Once daily", "Twice daily", "Thrice daily", "Every 6 hours", "At bedtime", "As needed"];

export default function PrescriptionsPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <Prescriptions />
    </Suspense>
  );
}

function Prescriptions() {
  const { supabase, profile } = useAuth();
  const params = useSearchParams();
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(params.get("appt"));
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!profile) return;
    (async () => {
      let query = supabase
        .from("appointments")
        .select("*, patient:patients(id, full_name, phone, gender), doctor:profiles(id, full_name, specialization)")
        .eq("status", "completed")
        .order("scheduled_at", { ascending: false });
      if (profile.role === "doctor") query = query.eq("doctor_id", profile.id);
      const { data } = await query;
      const list = (data as Appointment[]) ?? [];
      setAppts(list);
      if (list.length) {
        const { data: rx } = await supabase.from("prescriptions").select("appointment_id").in("appointment_id", list.map((a) => a.id));
        const c: Record<string, number> = {};
        (rx ?? []).forEach((r) => (c[r.appointment_id] = (c[r.appointment_id] ?? 0) + 1));
        setCounts(c);
      }
      setSelected((s) => s ?? list[0]?.id ?? null);
      setLoading(false);
    })();
  }, [supabase, profile]);

  useEffect(() => {
    const a = params.get("appt");
    if (a) setSelected(a);
  }, [params]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return appts.filter((a) => !s || a.patient?.full_name.toLowerCase().includes(s));
  }, [appts, q]);

  const current = appts.find((a) => a.id === selected) ?? null;

  return (
    <>
      <PageHeader title="Prescriptions" subtitle="Write and print prescriptions for completed consultations" />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="card no-print flex max-h-[calc(100vh-12rem)] flex-col overflow-hidden">
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-10" placeholder="Search patient…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {loading ? (
              <div className="space-y-2 p-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : filtered.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">No completed consultations yet. Complete an appointment first.</p>
            ) : (
              filtered.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelected(a.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition",
                    selected === a.id ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-slate-50"
                  )}
                >
                  <Avatar name={a.patient?.full_name ?? "?"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{a.patient?.full_name}</p>
                    <p className="truncate text-xs text-slate-500">{fmtDate(a.scheduled_at)} · Dr. {a.doctor?.full_name}</p>
                  </div>
                  {counts[a.id] ? (
                    <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">{counts[a.id]} Rx</span>
                  ) : (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">New</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {current ? (
          <RxEditor
            key={current.id}
            appt={current}
            editable={can.prescribe(profile) && (profile?.role === "admin" || current.doctor_id === profile?.id)}
            onCount={(n) => setCounts((c) => ({ ...c, [current.id]: n }))}
          />
        ) : (
          <div className="card">
            <EmptyState icon={FileText} title="Select a consultation" text="Choose a completed appointment on the left to write a prescription." />
          </div>
        )}
      </div>
    </>
  );
}

function RxEditor({ appt, editable, onCount }: { appt: Appointment; editable: boolean; onCount: (n: number) => void }) {
  const { supabase } = useAuth();
  const [items, setItems] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const empty = { medicine: "", dosage: "", frequency: "Twice daily", duration: "5 days", instructions: "" };
  const [f, setF] = useState(empty);

  useEffect(() => {
    supabase
      .from("prescriptions")
      .select("*")
      .eq("appointment_id", appt.id)
      .order("created_at")
      .then(({ data }) => {
        setItems((data as Prescription[]) ?? []);
        setLoading(false);
      });
  }, [supabase, appt.id]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.medicine.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("prescriptions")
      .insert({ ...f, appointment_id: appt.id })
      .select()
      .single();
    setSaving(false);
    if (error) return toast.error(error.message);
    const next = [...items, data as Prescription];
    setItems(next);
    onCount(next.length);
    setF(empty);
    toast.success(`${f.medicine} added`);
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("prescriptions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    onCount(next.length);
  };

  return (
    <div className="space-y-6 animate-slide-up">
      {editable && (
        <form onSubmit={add} className="card no-print p-5">
          <p className="mb-4 flex items-center gap-2 font-semibold text-ink">
            <Plus className="h-4 w-4 text-brand-600" /> Add medicine
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <input className="input xl:col-span-2" placeholder="Medicine name *" value={f.medicine} onChange={(e) => setF({ ...f, medicine: e.target.value })} required />
            <input className="input" placeholder="Dosage (e.g. 500 mg)" value={f.dosage} onChange={(e) => setF({ ...f, dosage: e.target.value })} />
            <select className="input" value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value })}>
              {FREQ.map((x) => <option key={x}>{x}</option>)}
            </select>
            <input className="input" placeholder="Duration (e.g. 5 days)" value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} />
            <input className="input sm:col-span-1 xl:col-span-2" placeholder="Instructions (e.g. after food)" value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} />
            <button className="btn-primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
            </button>
          </div>
        </form>
      )}

      {/* Printable prescription */}
      <div className="card print-area overflow-hidden">
        <div className="flex items-start justify-between border-b-2 border-brand-600 bg-gradient-to-r from-brand-50 to-white px-8 py-6">
          <Logo />
          <div className="text-right">
            <p className="font-semibold text-ink">Dr. {appt.doctor?.full_name}</p>
            <p className="text-sm text-slate-500">{appt.doctor?.specialization}</p>
          </div>
        </div>
        <div className="grid gap-4 border-b border-slate-100 px-8 py-5 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Patient</p>
            <p className="font-medium text-ink">{appt.patient?.full_name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Gender</p>
            <p className="font-medium text-ink">{appt.patient?.gender ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Date</p>
            <p className="font-medium text-ink">{fmtDateTime(appt.scheduled_at)}</p>
          </div>
          {appt.notes && (
            <div className="sm:col-span-3">
              <p className="text-xs text-slate-500">Diagnosis / notes</p>
              <p className="text-ink">{appt.notes}</p>
            </div>
          )}
        </div>

        <div className="px-8 py-6">
          <p className="mb-4 font-serif text-4xl italic text-brand-700">℞</p>
          {loading ? (
            <Skeleton className="h-24" />
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              <Pill className="mx-auto mb-2 h-6 w-6 text-slate-300" />
              No medicines added yet
            </div>
          ) : (
            <ol className="space-y-3">
              {items.map((it, i) => (
                <li key={it.id} className="group flex items-start gap-4 rounded-xl border border-slate-100 p-4">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                  <div className="flex-1">
                    <p className="font-semibold text-ink">
                      {it.medicine} {it.dosage && <span className="font-normal text-slate-500">— {it.dosage}</span>}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {[it.frequency, it.duration].filter(Boolean).join(" · ")}
                      {it.instructions && <span className="text-slate-500"> · {it.instructions}</span>}
                    </p>
                  </div>
                  {editable && (
                    <button onClick={() => remove(it.id)} className="no-print btn-ghost btn-sm h-8 w-8 px-0 text-slate-400 opacity-0 transition hover:text-rose-600 group-hover:opacity-100">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex items-end justify-between border-t border-slate-100 px-8 py-6">
          <p className="text-xs text-slate-400">Generated by MediCore · Rx #{appt.id.slice(0, 8).toUpperCase()}</p>
          <div className="text-center">
            <div className="mb-1 h-8 w-40 border-b border-slate-300" />
            <p className="text-xs text-slate-500">Doctor&apos;s signature</p>
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="no-print flex justify-end">
          <button onClick={() => window.print()} className="btn-secondary">
            <Printer className="h-4 w-4" /> Print prescription
          </button>
        </div>
      )}
    </div>
  );
}
