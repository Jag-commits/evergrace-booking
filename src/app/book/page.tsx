import type { Metadata } from "next";

import { BookingCalendar } from "@/components/booking-calendar";
import { getViewer } from "@/lib/auth";
import { getOpenSlots } from "@/lib/queries";

export const metadata: Metadata = { title: "Book a call" };

// always read fresh slots from the database
export const dynamic = "force-dynamic";

// Public page, visitors don't need an account to book.
export default async function BookPage() {
  const viewer = await getViewer();
  const slots = await getOpenSlots();

  return (
    <main className="mx-auto max-w-[760px] px-7 pb-20 pt-14">
      <h1 className="m-0 mb-3 text-[2.4em]">Book a call with our team</h1>
      <p className="m-0 mb-8 text-[1.2em] text-muted">
        Thinking about Premium? Pick a time and one of our staff will walk you through it and answer
        your questions. No pressure, no payment needed.
      </p>

      <div className="rounded-[20px] border-2 border-line bg-surface p-7">
        <BookingCalendar
          slots={slots}
          defaultName={viewer?.name ?? ""}
          defaultEmail={viewer?.email ?? ""}
        />
      </div>
    </main>
  );
}
