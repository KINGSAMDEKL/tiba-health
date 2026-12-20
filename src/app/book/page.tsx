/**
 * Layer: Route (Server Component)
 * Purpose: Public booking page — loads departments and doctors and renders the client
 *          BookingWizard, preselecting the department passed via `?dept=<slug>`.
 * Rules: Server component; `dynamic = "force-dynamic"`; public (no auth). Awaits `searchParams`
 *        (async request API); reads through repositories only; no SQL or business logic beyond
 *        presentation.
 * Used by: URL `/book` (linked from the home page, header and department cards).
 */
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { bookableDates } from "@/lib/dates";
import { eyebrow } from "@/lib/ui";
import { listIdarasWithCounts } from "@/server/repositories/departments";
import { listDoctorsWithIdara } from "@/server/repositories/doctors";

/** Always render on request: bookable options must reflect current active departments/doctors. */
export const dynamic = "force-dynamic";

/** Page title for the public booking flow. */
export const metadata = { title: "Weka miadi" };

type BookPageProps = {
  searchParams: Promise<{ dept?: string }>;
};

/**
 * Public booking page: loads departments and doctors through repositories, resolves the
 * `?dept=<slug>` query param to a preselected department id, and renders the client wizard.
 */
export default async function BookPage({ searchParams }: BookPageProps) {
  // --- Search param + data loading ---
  const { dept } = await searchParams;

  const departments = await listIdarasWithCounts();
  const doctors = await listDoctorsWithIdara();

  // Preselect the department clicked on the home page (`/book?dept=<slug>`); undefined if unknown.
  const initialIdaraId = departments.find((d) => d.slug === dept)?.id;

  // --- Presentation ---
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className={eyebrow}>Kuomba miadi mtandaoni</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Weka miadi</h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Chagua idara, mchague daktari na hifadhi nafasi ya uchunguzi. Utapata kumbukumbu ya papo
            hapo kufuatilia nafasi yako kwenye foleni.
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
          initialIdaraId={initialIdaraId}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
