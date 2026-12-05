"use client";

// BACKUP of the first look (day buttons instead of a month grid).
// Not used anywhere. To switch back, import this in src/app/book/page.tsx instead of BookingCalendar.

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

import { createBooking, type BookingFormState } from "@/actions/bookings";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { groupSlotsByDay } from "@/lib/domain";
import type { OpenSlot } from "@/lib/queries";
import { cn } from "@/lib/utils";

// Pick a day, then a time, then fill in your name and email. Nothing fancy.
export function BookingCalendarDayButtons({
  slots,
  defaultName,
  defaultEmail,
}: {
  slots: OpenSlot[];
  defaultName: string;
  defaultEmail: string;
}) {
  const days = groupSlotsByDay(slots);
  const [day, setDay] = useState(days[0]?.day ?? "");
  const [slotId, setSlotId] = useState("");
  const [state, formAction, pending] = useActionState<BookingFormState | null, FormData>(
    createBooking,
    null,
  );

  if (days.length === 0) {
    return (
      <p className="m-0 rounded-control border-2 border-line bg-bg px-4 py-3.5 text-[1.1em]">
        There are no open times right now. Please check back soon, or email us at{" "}
        <a href="mailto:hello@evergrace.example" className="font-bold underline">
          hello@evergrace.example
        </a>
        .
      </p>
    );
  }

  if (state?.ok) {
    return (
      <div>
        <p className="m-0 mb-4 rounded-control border-2 border-line bg-bg px-4 py-3.5 text-[1.1em]">
          {state.message}
        </p>
        {state.devUrl ? (
          <Link
            href={state.devUrl}
            className="inline-block w-full break-all rounded-control border-2 border-accent bg-accent-soft px-4 py-3.5 text-center font-bold text-accent-dark"
          >
            Confirm my booking (local link)
          </Link>
        ) : null}
      </div>
    );
  }

  const times = days.find((d) => d.day === day)?.slots ?? [];

  return (
    // onSubmit instead of action= so a failed try doesn't wipe their name and email
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => formAction(formData));
      }}
    >
      <h2 className="m-0 mb-3 text-[1.3em]">1. Pick a day</h2>
      <div className="mb-6 flex flex-wrap gap-2">
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            onClick={() => {
              setDay(d.day);
              setSlotId("");
            }}
            className={cn(
              "min-h-touch rounded-control border-2 px-4 py-2.5 font-bold",
              d.day === day ? "border-accent bg-accent text-white" : "border-line",
            )}
          >
            {d.slots[0].dayLabel}
          </button>
        ))}
      </div>

      <h2 className="m-0 mb-3 text-[1.3em]">2. Pick a time</h2>
      <div className="mb-6 flex flex-wrap gap-2">
        {times.map((slot) => (
          <button
            key={slot.id}
            type="button"
            onClick={() => setSlotId(slot.id)}
            className={cn(
              "min-h-touch rounded-control border-2 px-4 py-2.5 font-bold",
              slot.id === slotId ? "border-accent bg-accent text-white" : "border-line",
            )}
          >
            {slot.timeLabel} ({slot.minutes} min)
          </button>
        ))}
      </div>
      <input type="hidden" name="slotId" value={slotId} />
      {state?.fieldErrors?.slotId ? (
        <p className="m-0 mb-4 font-semibold text-warn" role="alert">
          {state.fieldErrors.slotId}
        </p>
      ) : null}

      <h2 className="m-0 mb-3 text-[1.3em]">3. Your details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="name" error={state?.fieldErrors?.name}>
          <Input id="name" name="name" required defaultValue={defaultName} autoComplete="name" />
        </Field>
        <Field label="Your email" htmlFor="email" error={state?.fieldErrors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            required
            defaultValue={defaultEmail}
            autoComplete="email"
          />
        </Field>
      </div>

      {state && !state.ok && state.message ? (
        <p
          className="m-0 mt-5 rounded-control border-2 border-[var(--notice-line)] bg-[var(--notice-bg)] px-4 py-3 text-[var(--notice-fg)]"
          role="alert"
        >
          {state.message}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="mt-6 w-full" disabled={pending}>
        {pending ? "Booking…" : "Book this call"}
      </Button>
    </form>
  );
}
