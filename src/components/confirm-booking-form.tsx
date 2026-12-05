"use client";

import Link from "next/link";
import { useActionState } from "react";

import { confirmBooking, type BookingFormState } from "@/actions/bookings";
import { Button } from "@/components/ui/button";

export function ConfirmBookingForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<BookingFormState | null, FormData>(
    confirmBooking,
    null,
  );

  if (state) {
    return (
      <div>
        <p
          className="m-0 mb-6 rounded-control border-2 border-line bg-bg px-4 py-3.5 text-[1.1em]"
          role={state.ok ? "status" : "alert"}
        >
          {state.message}
        </p>
        <Link href={state.ok ? "/" : "/book"} className="font-bold text-accent-dark underline">
          {state.ok ? "Back to home" : "Back to the calendar"}
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction}>
      <p className="m-0 mb-6 text-[1.1em] text-muted">
        Press the button below to lock in your time.
      </p>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Confirming…" : "Yes, confirm my call"}
      </Button>
    </form>
  );
}
