"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./auth-provider";
import { Field } from "./ui";
import type { Patient } from "@/lib/types";

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function PatientForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: Patient | null;
  onDone: (p: Patient) => void;
  onCancel: () => void;
}) {
  const { supabase } = useAuth();
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    full_name: initial?.full_name ?? "",
    dob: initial?.dob ?? "",
    gender: initial?.gender ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    blood_group: initial?.blood_group ?? "",
    address: initial?.address ?? "",
    allergies: initial?.allergies ?? "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.phone && !/^[0-9+\-\s]{7,15}$/.test(f.phone)) return toast.error("Enter a valid phone number");
    setSaving(true);
    const payload = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v]));
    const q = initial
      ? supabase.from("patients").update(payload).eq("id", initial.id).select().single()
      : supabase.from("patients").insert(payload).select().single();
    const { data, error } = await q;
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Patient updated" : "Patient registered successfully");
    onDone(data as Patient);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Full name *">
        <input className="input" value={f.full_name} onChange={set("full_name")} placeholder="e.g. Ananya Rao" required autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date of birth">
          <input type="date" className="input" value={f.dob} onChange={set("dob")} max={new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field label="Gender">
          <select className="input" value={f.gender} onChange={set("gender")}>
            <option value="">Select</option>
            <option>Male</option>
            <option>Female</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="Blood group">
          <select className="input" value={f.blood_group} onChange={set("blood_group")}>
            <option value="">Select</option>
            {BLOOD.map((b) => <option key={b}>{b}</option>)}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone">
          <input className="input" value={f.phone} onChange={set("phone")} placeholder="+91 98765 43210" />
        </Field>
        <Field label="Email">
          <input type="email" className="input" value={f.email} onChange={set("email")} placeholder="name@email.com" />
        </Field>
      </div>
      <Field label="Address">
        <input className="input" value={f.address} onChange={set("address")} placeholder="Street, city" />
      </Field>
      <Field label="Known allergies">
        <textarea className="input" value={f.allergies} onChange={set("allergies")} placeholder="e.g. Penicillin, peanuts" />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {initial ? "Save changes" : "Register patient"}
        </button>
      </div>
    </form>
  );
}
