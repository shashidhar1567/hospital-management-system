"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, UserPlus, Users, Phone, ChevronRight, Droplet } from "lucide-react";
import { useAuth, can } from "@/components/auth-provider";
import { Avatar, Badge, EmptyState, Modal, PageHeader, TableSkeleton, Tabs } from "@/components/ui";
import { PatientForm } from "@/components/patient-form";
import type { Patient } from "@/lib/types";
import { age, fmtDate } from "@/lib/utils";

type G = "all" | "Male" | "Female" | "Other";

export default function PatientsPage() {
  const { supabase, profile } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [gender, setGender] = useState<G>("all");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    supabase
      .from("patients")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setPatients((data as Patient[]) ?? []);
        setLoading(false);
      });
  }, [supabase]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return patients.filter(
      (p) =>
        (gender === "all" || p.gender === gender) &&
        (!s || p.full_name.toLowerCase().includes(s) || p.phone?.includes(s) || p.email?.toLowerCase().includes(s))
    );
  }, [patients, q, gender]);

  const count = (g: G) => (g === "all" ? patients.length : patients.filter((p) => p.gender === g).length);

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle={`${patients.length} registered patients`}
        actions={
          can.managePatients(profile) && (
            <button onClick={() => setOpen(true)} className="btn-primary">
              <UserPlus className="h-4 w-4" /> Register patient
            </button>
          )
        }
      />

      <div className="card animate-slide-up">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <Tabs
            value={gender}
            onChange={setGender}
            items={(["all", "Male", "Female", "Other"] as G[]).map((g) => ({
              value: g,
              label: g === "all" ? "All" : g,
              count: count(g),
            }))}
          />
          <div className="relative md:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search name, phone or email…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <TableSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={patients.length ? "No matching patients" : "No patients yet"}
            text={patients.length ? "Try a different search or filter." : "Register your first patient to get started."}
            action={
              !patients.length && can.managePatients(profile) ? (
                <button onClick={() => setOpen(true)} className="btn-primary">
                  <UserPlus className="h-4 w-4" /> Register patient
                </button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr>
                  <th className="table-head">Patient</th>
                  <th className="table-head">Age / Gender</th>
                  <th className="table-head">Blood</th>
                  <th className="table-head">Contact</th>
                  <th className="table-head">Registered</th>
                  <th className="table-head" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="group transition hover:bg-slate-50/70">
                    <td className="table-cell">
                      <Link href={`/patients/${p.id}`} className="flex items-center gap-3">
                        <Avatar name={p.full_name} size="sm" />
                        <div>
                          <p className="font-medium text-ink group-hover:text-brand-700">{p.full_name}</p>
                          <p className="text-xs text-slate-400">#{p.id.slice(0, 8).toUpperCase()}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="table-cell">
                      {age(p.dob) !== null ? `${age(p.dob)} yrs` : "—"}
                      {p.gender && <span className="text-slate-400"> · {p.gender}</span>}
                    </td>
                    <td className="table-cell">
                      {p.blood_group ? (
                        <Badge tone="red">
                          <Droplet className="h-3 w-3" />
                          {p.blood_group}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="table-cell">
                      {p.phone ? (
                        <span className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {p.phone}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="table-cell text-slate-500">{fmtDate(p.created_at)}</td>
                    <td className="table-cell text-right">
                      <Link href={`/patients/${p.id}`} className="btn-ghost btn-sm">
                        View <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Register new patient" description="Add the patient's basic and medical details." size="lg">
        <PatientForm
          onCancel={() => setOpen(false)}
          onDone={(p) => {
            setPatients((prev) => [p, ...prev]);
            setOpen(false);
          }}
        />
      </Modal>
    </>
  );
}
