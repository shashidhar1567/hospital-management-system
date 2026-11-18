"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  CalendarDays,
  IndianRupee,
  Clock,
  TrendingUp,
  ArrowUpRight,
  Download,
  CalendarClock,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import { useAuth } from "@/components/auth-provider";
import { Avatar, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import type { Appointment, Bill, Patient } from "@/lib/types";
import { cn, fmtTime, inr } from "@/lib/utils";

type Range = 7 | 30;

export default function DashboardPage() {
  const { supabase, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>(7);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);

  useEffect(() => {
    if (!profile) return;
    const since = new Date();
    since.setDate(since.getDate() - 30);
    since.setHours(0, 0, 0, 0);
    const until = new Date();
    until.setDate(until.getDate() + 7);

    const load = async () => {
      let apptQuery = supabase
        .from("appointments")
        .select("*, patient:patients(id, full_name, phone, gender), doctor:profiles(id, full_name, specialization)")
        .gte("scheduled_at", since.toISOString())
        .lte("scheduled_at", until.toISOString())
        .order("scheduled_at");
      if (profile.role === "doctor") apptQuery = apptQuery.eq("doctor_id", profile.id);

      const [p, a, b] = await Promise.all([
        supabase.from("patients").select("*").order("created_at", { ascending: false }),
        apptQuery,
        supabase.from("bills").select("*").gte("created_at", since.toISOString()),
      ]);
      setPatients((p.data as Patient[]) ?? []);
      setAppts((a.data as Appointment[]) ?? []);
      setBills((b.data as Bill[]) ?? []);
      setLoading(false);
    };
    load();

    // live-refresh when appointments change anywhere
    const ch = supabase
      .channel("dashboard-appts")
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, profile]);

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    const todays = appts.filter((a) => new Date(a.scheduled_at).toDateString() === today);
    const paid = bills.filter((b) => b.status === "paid");
    const unpaid = bills.filter((b) => b.status === "unpaid");
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const newThisMonth = patients.filter((p) => new Date(p.created_at) >= monthStart).length;
    return {
      todays,
      totalPatients: patients.length,
      newThisMonth,
      revenue: paid.reduce((s, b) => s + Number(b.amount), 0),
      pending: unpaid.reduce((s, b) => s + Number(b.amount), 0),
      pendingCount: unpaid.length,
    };
  }, [appts, bills, patients]);

  const trend = useMemo(() => {
    const days: { label: string; appointments: number; revenue: number }[] = [];
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toDateString();
      days.push({
        label: d.toLocaleDateString("en-IN", range === 7 ? { weekday: "short" } : { day: "numeric", month: "short" }),
        appointments: appts.filter((a) => new Date(a.scheduled_at).toDateString() === key).length,
        revenue: bills
          .filter((b) => b.status === "paid" && b.paid_at && new Date(b.paid_at).toDateString() === key)
          .reduce((s, b) => s + Number(b.amount), 0),
      });
    }
    return days;
  }, [appts, bills, range]);

  const statusSplit = useMemo(() => {
    const c = { scheduled: 0, completed: 0, cancelled: 0 };
    appts.forEach((a) => c[a.status]++);
    return [
      { name: "Scheduled", value: c.scheduled, color: "#0ea5e9" },
      { name: "Completed", value: c.completed, color: "#0ea694" },
      { name: "Cancelled", value: c.cancelled, color: "#f43f5e" },
    ];
  }, [appts]);

  const byDoctor = useMemo(() => {
    const m = new Map<string, number>();
    appts.forEach((a) => {
      const n = a.doctor?.full_name ?? "Unknown";
      m.set(n, (m.get(n) ?? 0) + 1);
    });
    return [...m.entries()]
      .map(([name, count]) => ({ name: "Dr. " + name.split(" ")[0], count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [appts]);

  const exportCSV = () => {
    const rows = [
      ["Date", "Time", "Patient", "Doctor", "Status", "Reason"],
      ...appts.map((a) => [
        new Date(a.scheduled_at).toLocaleDateString("en-IN"),
        fmtTime(a.scheduled_at),
        a.patient?.full_name ?? "",
        a.doctor?.full_name ?? "",
        a.status,
        (a.reason ?? "").replace(/,/g, " "),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `appointments-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const cards = [
    {
      label: "Total patients",
      value: stats.totalPatients.toLocaleString("en-IN"),
      hint: `+${stats.newThisMonth} this month`,
      icon: Users,
      tone: "from-brand-500 to-brand-700",
    },
    {
      label: "Today's appointments",
      value: stats.todays.length,
      hint: `${stats.todays.filter((a) => a.status === "completed").length} completed`,
      icon: CalendarDays,
      tone: "from-sky-500 to-indigo-600",
    },
    {
      label: "Revenue (30 days)",
      value: inr(stats.revenue),
      hint: "From paid invoices",
      icon: IndianRupee,
      tone: "from-emerald-500 to-teal-600",
    },
    {
      label: "Pending payments",
      value: inr(stats.pending),
      hint: `${stats.pendingCount} unpaid invoices`,
      icon: Clock,
      tone: "from-amber-500 to-orange-600",
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={profile?.role === "doctor" ? "Your practice at a glance" : "Hospital overview and reports"}
        actions={
          <>
            <button onClick={exportCSV} className="btn-secondary" disabled={loading}>
              <Download className="h-4 w-4" /> Export report
            </button>
            <Link href="/appointments?new=1" className="btn-primary">
              <CalendarClock className="h-4 w-4" /> New appointment
            </Link>
          </>
        }
      />

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon, tone }, i) => (
          <div key={label} className="card p-5 animate-slide-up" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-slate-500">{label}</p>
              <div className={cn("grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", tone)}>
                <Icon className="h-[18px] w-[18px]" />
              </div>
            </div>
            {loading ? (
              <Skeleton className="mt-3 h-8 w-28" />
            ) : (
              <p className="mt-2 text-[28px] font-semibold tracking-tight text-ink tabular-nums">{value}</p>
            )}
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500" /> {hint}
            </p>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-ink">Appointments & revenue</p>
              <p className="text-xs text-slate-500">Last {range} days</p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              {([7, 30] as Range[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={cn("rounded-md px-3 py-1.5 transition", range === r ? "bg-white shadow-sm text-ink" : "text-slate-500")}
                >
                  {r}D
                </button>
              ))}
            </div>
          </div>
          <div className="h-72">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ left: -10, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0ea694" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#0ea694" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="l" allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="r" orientation="right" hide />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 10px 30px -10px rgba(15,23,42,.2)", fontSize: 13 }}
                    formatter={(v, n) => (n === "revenue" ? [inr(Number(v)), "Revenue"] : [v, "Appointments"])}
                  />
                  <Area yAxisId="r" type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2} fill="url(#gR)" />
                  <Area yAxisId="l" type="monotone" dataKey="appointments" stroke="#0ea694" strokeWidth={2.5} fill="url(#gA)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex gap-5 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-500" /> Appointments</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-indigo-500" /> Revenue</span>
          </div>
        </div>

        <div className="card p-5">
          <p className="font-semibold text-ink">Appointment status</p>
          <p className="text-xs text-slate-500">Last 30 days</p>
          <div className="relative mx-auto h-52">
            {loading ? (
              <Skeleton className="mx-auto mt-4 h-44 w-44 rounded-full" />
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusSplit} dataKey="value" innerRadius={62} outerRadius={84} paddingAngle={3} stroke="none">
                      {statusSplit.map((s) => (
                        <Cell key={s.name} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 13 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <p className="text-2xl font-semibold text-ink">{appts.length}</p>
                    <p className="text-xs text-slate-500">Total</p>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="mt-2 space-y-2">
            {statusSplit.map((s) => (
              <div key={s.name} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
                <span className="font-medium tabular-nums text-ink">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom row */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <p className="font-semibold text-ink">Today&apos;s schedule</p>
              <p className="text-xs text-slate-500">{stats.todays.length} appointments</p>
            </div>
            <Link href="/appointments" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
              View all <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : stats.todays.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No appointments today" text="Booked appointments for today will show up here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.todays.map((a) => (
                <li key={a.id} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-slate-50/70">
                  <div className="w-20 shrink-0 whitespace-nowrap text-center">
                    <p className="text-sm font-semibold text-ink">{fmtTime(a.scheduled_at)}</p>
                  </div>
                  <div className="h-10 w-px bg-slate-200" />
                  <Avatar name={a.patient?.full_name ?? "?"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/patients/${a.patient_id}`} className="truncate text-sm font-medium text-ink hover:text-brand-700">
                      {a.patient?.full_name}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      Dr. {a.doctor?.full_name} · {a.reason || "General consultation"}
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <p className="font-semibold text-ink">{profile?.role === "doctor" ? "Recent patients" : "Workload by doctor"}</p>
          <p className="mb-4 text-xs text-slate-500">Last 30 days</p>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : profile?.role !== "doctor" && byDoctor.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byDoctor} layout="vertical" margin={{ left: 10, right: 10 }}>
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
                  <Bar dataKey="count" name="Appointments" fill="#0ea694" radius={[0, 8, 8, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ul className="space-y-3">
              {patients.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <Link href={`/patients/${p.id}`} className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-slate-50">
                    <Avatar name={p.full_name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{p.full_name}</p>
                      <p className="text-xs text-slate-500">{p.phone ?? "—"}</p>
                    </div>
                  </Link>
                </li>
              ))}
              {patients.length === 0 && <p className="text-sm text-slate-500">No patients yet.</p>}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
