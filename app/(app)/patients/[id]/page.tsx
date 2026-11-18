"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarPlus,
  Pencil,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Droplet,
  Cake,
  AlertTriangle,
  CalendarDays,
  Pill,
  Receipt,
} from "lucide-react";
import { useAuth, can } from "@/components/auth-provider";
import { Avatar, Badge, EmptyState, Modal, Skeleton, StatusBadge, Tabs } from "@/components/ui";
import { PatientForm } from "@/components/patient-form";
import type { Appointment, Bill, Patient, Prescription } from "@/lib/types";
import { age, fmtDate, fmtDateTime, inr } from "@/lib/utils";

type Tab = "appointments" | "prescriptions" | "bills";

export default function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { supabase, profile } = useAuth();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [rx, setRx] = useState<(Prescription & { appointment: Appointment })[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("appointments");
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: p } = await supabase.from("patients").select("*").eq("id", id).single();
      const { data: a } = await supabase
        .from("appointments")
        .select("*, doctor:profiles(id, full_name, specialization)")
        .eq("patient_id", id)
        .order("scheduled_at", { ascending: false });
      const ids = (a ?? []).map((x) => x.id);
      const [r, b] = ids.length
        ? await Promise.all([
            supabase
              .from("prescriptions")
              .select("*, appointment:appointments(*, doctor:profiles(full_name))")
              .in("appointment_id", ids)
              .order("created_at", { ascending: false }),
            supabase.from("bills").select("*").in("appointment_id", ids).order("created_at", { ascending: false }),
          ])
        : [{ data: [] }, { data: [] }];
      setPatient(p as Patient);
      setAppts((a as Appointment[]) ?? []);
      setRx((r.data as never) ?? []);
      setBills((b.data as Bill[]) ?? []);
      setLoading(false);
    })();
  }, [supabase, id]);

  const remove = async () => {
    const { error } = await supabase.from("patients").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Patient deleted");
    router.replace("/patients");
  };

  if (loading)
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );

  if (!patient)
    return <EmptyState icon={AlertTriangle} title="Patient not found" action={<Link href="/patients" className="btn-secondary">Back to patients</Link>} />;

  const totalBilled = bills.reduce((s, b) => s + Number(b.amount), 0);
  const outstanding = bills.filter((b) => b.status === "unpaid").reduce((s, b) => s + Number(b.amount), 0);

  return (
    <>
      <Link href="/patients" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> All patients
      </Link>

      <div className="card overflow-hidden animate-slide-up">
        <div className="h-24 bg-gradient-to-r from-brand-600 via-brand-500 to-sky-500" />
        <div className="px-6 pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="-mt-8 rounded-full ring-4 ring-white">
                <Avatar name={patient.full_name} size="lg" />
              </div>
              <div className="pt-3">
                <h1 className="text-xl font-semibold text-ink">{patient.full_name}</h1>
                <p className="text-sm text-slate-500">Patient ID #{patient.id.slice(0, 8).toUpperCase()} · since {fmtDate(patient.created_at)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:pt-4">
              {can.managePatients(profile) && (
                <button onClick={() => setEditing(true)} className="btn-secondary">
                  <Pencil className="h-4 w-4" /> Edit
                </button>
              )}
              {profile?.role === "admin" && (
                <button onClick={() => setConfirmDelete(true)} className="btn-secondary text-rose-600 hover:bg-rose-50">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              {can.book(profile) && (
                <Link href={`/appointments?new=1&patient=${patient.id}`} className="btn-primary">
                  <CalendarPlus className="h-4 w-4" /> Book appointment
                </Link>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Info icon={Cake} label="Age" value={age(patient.dob) !== null ? `${age(patient.dob)} years · ${patient.gender ?? ""}` : patient.gender ?? "—"} />
            <Info icon={Droplet} label="Blood group" value={patient.blood_group ?? "—"} />
            <Info icon={Phone} label="Phone" value={patient.phone ?? "—"} />
            <Info icon={Mail} label="Email" value={patient.email ?? "—"} />
            <Info icon={MapPin} label="Address" value={patient.address ?? "—"} className="sm:col-span-2" />
            <Info icon={Receipt} label="Total billed" value={inr(totalBilled)} />
            <Info icon={Receipt} label="Outstanding" value={inr(outstanding)} highlight={outstanding > 0} />
          </div>

          {patient.allergies && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <span className="font-semibold">Allergies:</span> {patient.allergies}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "appointments", label: "Appointments", count: appts.length },
            { value: "prescriptions", label: "Prescriptions", count: rx.length },
            { value: "bills", label: "Bills", count: bills.length },
          ]}
        />
      </div>

      <div className="card mt-4 animate-slide-up">
        {tab === "appointments" &&
          (appts.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No appointments yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {appts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-50 text-center ring-1 ring-slate-200">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-brand-600">
                        {new Date(a.scheduled_at).toLocaleDateString("en-IN", { month: "short" })}
                      </p>
                      <p className="text-base font-bold leading-none text-ink">{new Date(a.scheduled_at).getDate()}</p>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{a.reason || "General consultation"}</p>
                    <p className="text-sm text-slate-500">
                      Dr. {a.doctor?.full_name} · {a.doctor?.specialization} · {fmtDateTime(a.scheduled_at)}
                    </p>
                    {a.notes && <p className="mt-1 text-sm text-slate-600">📝 {a.notes}</p>}
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          ))}

        {tab === "prescriptions" &&
          (rx.length === 0 ? (
            <EmptyState icon={Pill} title="No prescriptions yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {rx.map((r) => (
                <li key={r.id} className="flex items-start gap-4 px-5 py-4">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <Pill className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-ink">
                      {r.medicine} {r.dosage && <span className="font-normal text-slate-500">· {r.dosage}</span>}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {r.frequency && <Badge tone="violet">{r.frequency}</Badge>}
                      {r.duration && <Badge tone="slate">{r.duration}</Badge>}
                    </div>
                    {r.instructions && <p className="mt-1.5 text-sm text-slate-600">{r.instructions}</p>}
                  </div>
                  <p className="text-right text-xs text-slate-400">
                    Dr. {r.appointment?.doctor?.full_name}
                    <br />
                    {fmtDate(r.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          ))}

        {tab === "bills" &&
          (bills.length === 0 ? (
            <EmptyState icon={Receipt} title="No bills yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {bills.map((b) => (
                <li key={b.id} className="flex items-center gap-4 px-5 py-4">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-ink">INV-{b.id.slice(0, 6).toUpperCase()}</p>
                    <p className="text-sm text-slate-500">{fmtDate(b.created_at)}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-ink">{inr(b.amount)}</p>
                  <StatusBadge status={b.status} />
                  <Link href={`/billing?invoice=${b.id}`} className="btn-ghost btn-sm">View</Link>
                </li>
              ))}
            </ul>
          ))}
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit patient" size="lg">
        <PatientForm
          initial={patient}
          onCancel={() => setEditing(false)}
          onDone={(p) => {
            setPatient(p);
            setEditing(false);
          }}
        />
      </Modal>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete patient?">
        <p className="text-sm text-slate-600">
          This permanently removes <b>{patient.full_name}</b> along with all their appointments, prescriptions and bills.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={() => setConfirmDelete(false)} className="btn-secondary">Cancel</button>
          <button onClick={remove} className="btn-danger">Delete permanently</button>
        </div>
      </Modal>
    </>
  );
}

function Info({
  icon: Icon,
  label,
  value,
  className,
  highlight,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  className?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`flex items-start gap-3 rounded-xl bg-slate-50 p-3 ${className ?? ""}`}>
      <Icon className="mt-0.5 h-4 w-4 text-slate-400" />
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className={`truncate text-sm font-medium ${highlight ? "text-amber-700" : "text-ink"}`}>{value}</p>
      </div>
    </div>
  );
}
