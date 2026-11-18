import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "MediCore — Hospital Management System",
  description: "Patients, appointments, prescriptions and billing in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">
        {children}
        <Toaster position="top-right" richColors closeButton toastOptions={{ className: "!rounded-xl !font-sans" }} />
      </body>
    </html>
  );
}
