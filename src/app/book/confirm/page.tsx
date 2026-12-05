import type { Metadata } from "next";

import { ConfirmBookingForm } from "@/components/confirm-booking-form";

export const metadata: Metadata = { title: "Confirm your call" };

// The link in the email lands here. We make them press a button instead of confirming
// on page load, so email link scanners can't confirm bookings by accident.
export default async function ConfirmBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <main className="mx-auto max-w-[560px] px-7 pb-20 pt-16">
      <div className="rounded-[20px] border-2 border-line bg-surface px-10 py-11 text-center">
        <h1 className="m-0 mb-3 text-[2em]">Confirm your call</h1>
        <ConfirmBookingForm token={token ?? ""} />
      </div>
    </main>
  );
}
