import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { bookableDates } from "@/lib/dates";
import { eyebrow } from "@/lib/ui";
import { listDepartmentsWithCounts } from "@/server/repositories/departments";
import { listDoctorsWithDepartment } from "@/server/repositories/doctors";

export const dynamic = "force-dynamic";

export const metadata = { title: "Book an appointment" };

type BookPageProps = {
  searchParams: Promise<{ dept?: string }>;
};

export default async function BookPage({ searchParams }: BookPageProps) {
  const { dept } = await searchParams;

  const departments = listDepartmentsWithCounts();
  const doctors = listDoctorsWithDepartment();

  const initialDepartmentId = departments.find((d) => d.slug === dept)?.id;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className={eyebrow}>Online booking</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Book an appointment
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Choose a department, pick a doctor and reserve a consultation slot. You&apos;ll receive an
            instant reference to track your place in the queue.
          </p>
        </div>

        <BookingWizard
          departments={departments.map((d) => ({
            id: d.id,
            name: d.name,
            slug: d.slug,
            description: d.description,
            doctor_count: d.doctor_count,
          }))}
          doctors={doctors.map((d) => ({
            id: d.id,
            name: d.name,
            title: d.title,
            specialty: d.specialty,
            room: d.room,
            department_id: d.department_id,
          }))}
          dates={bookableDates()}
          initialDepartmentId={initialDepartmentId}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
