"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Activity, CalendarCheck, Mail, Lock, User, Stethoscope, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/ui";
import { cn } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const supabase = createClient();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "receptionist",
    specialization: "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (error) throw error;
        toast.success("Welcome back!");
        router.replace("/dashboard");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: {
              full_name: form.full_name,
              role: form.role,
              specialization: form.role === "doctor" ? form.specialization : null,
            },
          },
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Account created");
          router.replace("/dashboard");
          router.refresh();
        } else {
          toast.success("Check your inbox to confirm your email, then sign in.");
          setMode("signin");
        }
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-brand-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--color-brand-600)_0%,_transparent_55%),radial-gradient(ellipse_at_bottom_right,_#1e3a8a_0%,_transparent_50%)] opacity-90" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo light />

          <div className="max-w-md">
            <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white">
              Care runs smoother when everything is in one place.
            </h1>
            <p className="mt-4 text-brand-100/80">
              Patients, appointments, prescriptions and billing — connected, secure and updating live for every
              member of your team.
            </p>

            <div className="mt-10 space-y-3">
              {[
                { icon: CalendarCheck, title: "Smart scheduling", text: "Book doctors in seconds, no double-booking" },
                { icon: Activity, title: "Real-time alerts", text: "Doctors are notified the moment a slot is booked" },
                { icon: ShieldCheck, title: "Role-based access", text: "Admins, doctors and reception see what they need" },
              ].map(({ icon: Icon, title, text }, i) => (
                <div
                  key={title}
                  className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm animate-slide-up"
                  style={{ animationDelay: `${i * 90}ms` }}
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-400/20 text-brand-200">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="text-sm text-brand-100/70">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-brand-100/50">© {new Date().getFullYear()} MediCore Hospital Suite</p>
        </div>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm animate-slide-up">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            {mode === "signin" ? "Sign in to your account" : "Create your account"}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === "signin" ? "Enter your credentials to access the dashboard." : "The first account created becomes the admin."}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-lg py-2 text-sm font-medium transition",
                  mode === m ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                {m === "signin" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <IconInput icon={User} placeholder="Full name" value={form.full_name} onChange={set("full_name")} required />
            )}
            <IconInput icon={Mail} type="email" placeholder="you@hospital.com" value={form.email} onChange={set("email")} required />
            <IconInput
              icon={Lock}
              type="password"
              placeholder="Password (min 6 characters)"
              value={form.password}
              onChange={set("password")}
              minLength={6}
              required
            />
            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(["receptionist", "doctor"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setForm({ ...form, role: r })}
                      className={cn(
                        "rounded-xl border px-3 py-2.5 text-sm font-medium capitalize transition",
                        form.role === r
                          ? "border-brand-500 bg-brand-50 text-brand-800 ring-4 ring-brand-500/10"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                {form.role === "doctor" && (
                  <IconInput
                    icon={Stethoscope}
                    placeholder="Specialization (e.g. Cardiology)"
                    value={form.specialization}
                    onChange={set("specialization")}
                    required
                  />
                )}
              </>
            )}

            <button type="submit" disabled={loading} className="btn-primary h-11 w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {mode === "signin" ? "Sign in" : "Create account"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function IconInput({
  icon: Icon,
  ...props
}: { icon: React.ComponentType<{ className?: string }> } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input {...props} className="input h-11 pl-10" />
    </div>
  );
}
