import { Suspense } from "react";
import { AuthProvider } from "@/components/auth-provider";
import { Shell } from "@/components/shell";

function AppLoading() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="text-sm text-slate-500">Loading MediCore…</p>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppLoading />}>
      <AuthProvider>
        <Shell>{children}</Shell>
      </AuthProvider>
    </Suspense>
  );
}
