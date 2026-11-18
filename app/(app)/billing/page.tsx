"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Receipt,
  Plus,
  Loader2,
  IndianRupee,
  Clock,
  FileCheck2,
  Printer,
  CreditCard,
  Smartphone,
  Banknote,
  Search,
} from "lucide-react";
import { useAuth, can } from "@/components/auth-provider";
import { Avatar, EmptyState, Field, Logo, Modal, PageHeader, StatusBadge, TableSkeleton, Tabs } from "@/components/ui";
import type { Appointment, Bill } from "@/lib/types";
import { cn, fmtDate, fmtDateTime, inr } from "@/lib/utils";

type F = "all" | "unpaid" | "paid";

export default function BillingPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <Billing />
    </Suspense>
  );
}

const BILL_SELECT =
  "*, appointment:appointments(*, patient:patients(id, full_name, phone, gender), doctor:profiles(id, full_name, specialization, consultation_fee))";

function Billing() {
  const { supabase, profile } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<F>("all");
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(!!params.get("appt"));
  const [paying, setPaying] = useState<Bill | null>(null);
  const [viewing, setViewing] = useState<string | null>(params.get("invoice"));

  const load = useCallback(async () => {
    const { data } = await supabase.from("bills").select(BILL_SELECT).order("created_at", { ascending: false });
    setBills((data as Bill[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  // Deep links: /billing?appt=<id> opens "create", /billing?invoice=<id> opens the invoice
  useEffect(() => {
    if (params.get("appt")) setCreateOpen(true);
    if (params.get("invoice")) setViewing(params.get("invoice"));
  }, [params]);

  const totals = useMemo(() => {
    const paid = bills.filter((b) => b.status === "paid");
    const unpaid = bills.filter((b) => b.status === "unpaid");
    return {
      collected: paid.reduce((s, b) => s + Number(b.amount), 0),
      outstanding: unpaid.reduce((s, b) => s + Number(b.amount), 0),
      paidCount: paid.length,
      unpaidCount: unpaid.length,
    };
  }, [bills]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return bills.filter(
      (b) =>
        (filter === "all" || b.status === filter) &&
        (!s || b.appointment?.patient?.full_name.toLowerCase().includes(s) || b.id.startsWith(s))
    );
  }, [bills, filter, q]);

  const viewBill = bills.find((b) => b.id === viewing) ?? null;

  const clearParams = () => {
    if (params.toString()) router.replace("/billing");
  };

  return (
    <>
      <PageHeader
        title="Billing"
        subtitle="Invoices, payments and outstanding dues"
        actions={
          can.bill(profile) && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> New invoice
            </button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Collected", value: inr(totals.collected), sub: `${totals.paidCount} paid invoices`, icon: IndianRupee, tone: "bg-emerald-50 text-emerald-600" },
          { label: "Outstanding", value: inr(totals.outstanding), sub: `${totals.unpaidCount} awaiting payment`, icon: Clock, tone: "bg-amber-50 text-amber-600" },
          { label: "Total invoices", value: bills.length, sub: "All time", icon: FileCheck2, tone: "bg-sky-50 text-sky-600" },
        ].map(({ label, value, sub, icon: Icon, tone }, i) => (
          <div key={label} className="card flex items-center gap-4 p-5 animate-slide-up" style={{ animationDelay: `${i * 60}ms` }}>
            <div className={cn("grid h-12 w-12 place-items-center rounded-2xl", tone)}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-slate-500">{label}</p>
              <p className="text-xl font-semibold tabular-nums text-ink">{value}</p>
              <p className="text-xs text-slate-400">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card animate-slide-up">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { value: "all", label: "All", count: bills.length },
              { value: "unpaid", label: "Unpaid", count: totals.unpaidCount },
              { value: "paid", label: "Paid", count: totals.paidCount },
            ]}
          />
          <div className="relative md:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search patient…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <TableSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Receipt} title="No invoices" text="Create an invoice for a completed consultation." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <th className="table-head">Invoice</th>
                  <th className="table-head">Patient</th>
                  <th className="table-head">Doctor</th>
                  <th className="table-head text-right">Amount</th>
                  <th className="table-head">Status</th>
                  <th className="table-head" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id} className="transition hover:bg-slate-50/70">
                    <td className="table-cell">
                      <p className="font-mono text-[13px] font-medium text-ink">INV-{b.id.slice(0, 6).toUpperCase()}</p>
                      <p className="text-xs text-slate-400">{fmtDate(b.created_at)}</p>
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={b.appointment?.patient?.full_name ?? "?"} size="sm" />
                        <span className="font-medium text-ink">{b.appointment?.patient?.full_name}</span>
                      </div>
                    </td>
                    <td className="table-cell text-slate-500">Dr. {b.appointment?.doctor?.full_name}</td>
                    <td className="table-cell text-right font-semibold tabular-nums text-ink">{inr(b.amount)}</td>
                    <td className="table-cell">
                      <StatusBadge status={b.status} />
                      {b.payment_method && <span className="ml-2 text-xs text-slate-400">{b.payment_method}</span>}
                    </td>
                    <td className="table-cell">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setViewing(b.id)} className="btn-ghost btn-sm">View</button>
                        {b.status === "unpaid" && can.bill(profile) && (
                          <button onClick={() => setPaying(b)} className="btn-primary btn-sm">Record payment</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          clearParams();
        }}
        title="Create invoice"
        description="Bill a completed consultation"
        size="lg"
      >
        <CreateInvoice
          defaultAppt={params.get("appt") ?? ""}
          billedIds={bills.map((b) => b.appointment_id)}
          onCancel={() => {
            setCreateOpen(false);
            clearParams();
          }}
          onDone={async (id) => {
            setCreateOpen(false);
            clearParams();
            await load();
            setViewing(id);
          }}
        />
      </Modal>

      <Modal open={!!paying} onClose={() => setPaying(null)} title="Record payment" description={paying ? `${inr(paying.amount)} · ${paying.appointment?.patient?.full_name}` : ""}>
        {paying && (
          <PayForm
            bill={paying}
            onCancel={() => setPaying(null)}
            onDone={(b) => {
              setBills((prev) => prev.map((x) => (x.id === b.id ? { ...x, ...b } : x)));
              setPaying(null);
            }}
          />
        )}
      </Modal>

      <Modal
        open={!!viewBill}
        onClose={() => {
          setViewing(null);
          clearParams();
        }}
        title="Invoice"
        size="lg"
      >
        {viewBill && <Invoice bill={viewBill} />}
      </Modal>
    </>
  );
}

function CreateInvoice({
  defaultAppt,
  billedIds,
  onDone,
  onCancel,
}: {
  defaultAppt: string;
  billedIds: string[];
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const { supabase } = useAuth();
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ appointment_id: defaultAppt, consultation: 0, medicines: 0, tests: 0, discount: 0 });

  useEffect(() => {
    supabase
      .from("appointments")
      .select("*, patient:patients(id, full_name), doctor:profiles(id, full_name, consultation_fee)")
      .eq("status", "completed")
      .order("scheduled_at", { ascending: false })
      .then(({ data }) => {
        const list = ((data as Appointment[]) ?? []).filter((a) => !billedIds.includes(a.id));
        setAppts(list);
        const pre = list.find((a) => a.id === defaultAppt);
        if (pre) setF((x) => ({ ...x, consultation: Number(pre.doctor?.consultation_fee ?? 500) }));
      });
  }, [supabase, billedIds, defaultAppt]);

  const total = Math.max(0, f.consultation + f.medicines + f.tests - f.discount);
  const num = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) || 0 });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.appointment_id) return toast.error("Select a consultation");
    if (f.discount > f.consultation + f.medicines + f.tests) return toast.error("Discount can't exceed the subtotal");
    setSaving(true);
    const { data, error } = await supabase.from("bills").insert(f).select("id").single();
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Invoice created");
    onDone(data.id);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Consultation *">
        <select
          className="input"
          value={f.appointment_id}
          onChange={(e) => {
            const a = appts.find((x) => x.id === e.target.value);
            setF({ ...f, appointment_id: e.target.value, consultation: Number(a?.doctor?.consultation_fee ?? 500) });
          }}
          required
        >
          <option value="">Select completed appointment</option>
          {appts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.patient?.full_name} — Dr. {a.doctor?.full_name} — {fmtDate(a.scheduled_at)}
            </option>
          ))}
        </select>
        {appts.length === 0 && <p className="mt-1.5 text-xs text-slate-500">All completed consultations are already billed.</p>}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["consultation", "Consultation fee"],
            ["medicines", "Medicines"],
            ["tests", "Lab tests"],
            ["discount", "Discount"],
          ] as const
        ).map(([k, l]) => (
          <Field key={k} label={l}>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
              <input type="number" min={0} className="input pl-8 tabular-nums" value={f[k] || ""} onChange={num(k)} placeholder="0" />
            </div>
          </Field>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-brand-600 to-brand-700 px-5 py-4 text-white">
        <span className="text-sm text-brand-100">Total payable</span>
        <span className="text-2xl font-semibold tabular-nums">{inr(total)}</span>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create invoice
        </button>
      </div>
    </form>
  );
}

function PayForm({ bill, onDone, onCancel }: { bill: Bill; onDone: (b: Partial<Bill> & { id: string }) => void; onCancel: () => void }) {
  const { supabase } = useAuth();
  const [method, setMethod] = useState("UPI");
  const [saving, setSaving] = useState(false);
  const methods = [
    { v: "UPI", icon: Smartphone },
    { v: "Card", icon: CreditCard },
    { v: "Cash", icon: Banknote },
  ];
  const pay = async () => {
    setSaving(true);
    const patch = { status: "paid" as const, payment_method: method, paid_at: new Date().toISOString() };
    const { error } = await supabase.from("bills").update(patch).eq("id", bill.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Payment of ${inr(bill.amount)} recorded`);
    onDone({ id: bill.id, ...patch });
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        {methods.map(({ v, icon: Icon }) => (
          <button
            key={v}
            onClick={() => setMethod(v)}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl border p-4 text-sm font-medium transition",
              method === v ? "border-brand-500 bg-brand-50 text-brand-800 ring-4 ring-brand-500/10" : "border-slate-200 text-slate-600 hover:border-slate-300"
            )}
          >
            <Icon className="h-5 w-5" />
            {v}
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button onClick={pay} className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Confirm {inr(bill.amount)}
        </button>
      </div>
    </div>
  );
}

function Invoice({ bill }: { bill: Bill }) {
  const a = bill.appointment;
  const rows = [
    ["Consultation fee", bill.consultation],
    ["Medicines", bill.medicines],
    ["Lab tests", bill.tests],
  ].filter(([, v]) => Number(v) > 0) as [string, number][];

  return (
    <div>
      <div className="print-area rounded-xl border border-slate-200 p-6">
        <div className="flex items-start justify-between">
          <Logo />
          <div className="text-right">
            <p className="font-mono text-sm font-semibold text-ink">INV-{bill.id.slice(0, 6).toUpperCase()}</p>
            <p className="text-xs text-slate-500">{fmtDate(bill.created_at)}</p>
            <div className="mt-1"><StatusBadge status={bill.status} /></div>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Billed to</p>
            <p className="font-medium text-ink">{a?.patient?.full_name}</p>
            <p className="text-slate-500">{a?.patient?.phone}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Consultation</p>
            <p className="font-medium text-ink">Dr. {a?.doctor?.full_name}</p>
            <p className="text-slate-500">{a && fmtDateTime(a.scheduled_at)}</p>
          </div>
        </div>
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
              <th className="pb-2 font-semibold">Description</th>
              <th className="pb-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([l, v]) => (
              <tr key={l} className="border-b border-slate-100">
                <td className="py-2.5 text-slate-700">{l}</td>
                <td className="py-2.5 text-right tabular-nums text-ink">{inr(v)}</td>
              </tr>
            ))}
            {Number(bill.discount) > 0 && (
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-emerald-700">Discount</td>
                <td className="py-2.5 text-right tabular-nums text-emerald-700">− {inr(bill.discount)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-4 font-semibold text-ink">Total</td>
              <td className="pt-4 text-right text-xl font-semibold tabular-nums text-ink">{inr(bill.amount)}</td>
            </tr>
          </tfoot>
        </table>
        {bill.status === "paid" && bill.paid_at && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            Paid via {bill.payment_method} on {fmtDateTime(bill.paid_at)}
          </p>
        )}
      </div>
      <div className="no-print mt-4 flex justify-end">
        <button onClick={() => window.print()} className="btn-secondary">
          <Printer className="h-4 w-4" /> Print invoice
        </button>
      </div>
    </div>
  );
}
