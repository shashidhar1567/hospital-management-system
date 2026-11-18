export type Role = "admin" | "doctor" | "receptionist";

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  role: Role;
  specialization: string | null;
  consultation_fee: number | null;
};

export type Patient = {
  id: string;
  full_name: string;
  dob: string | null;
  gender: "Male" | "Female" | "Other" | null;
  phone: string | null;
  email: string | null;
  blood_group: string | null;
  address: string | null;
  allergies: string | null;
  created_at: string;
};

export type AppointmentStatus = "scheduled" | "completed" | "cancelled";

export type Appointment = {
  id: string;
  patient_id: string;
  doctor_id: string;
  scheduled_at: string;
  reason: string | null;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
  patient?: Pick<Patient, "id" | "full_name" | "phone" | "gender"> | null;
  doctor?: Pick<Profile, "id" | "full_name" | "specialization" | "consultation_fee"> | null;
};

export type Prescription = {
  id: string;
  appointment_id: string;
  medicine: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
  created_at: string;
};

export type Bill = {
  id: string;
  appointment_id: string;
  consultation: number;
  medicines: number;
  tests: number;
  discount: number;
  amount: number;
  status: "unpaid" | "paid";
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
  appointment?: Appointment | null;
};

export type Notification = {
  id: string;
  user_id: string;
  title: string;
  message: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
};
