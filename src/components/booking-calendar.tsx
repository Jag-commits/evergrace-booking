"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

import { createBooking, type BookingFormState } from "@/actions/bookings";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { groupSlotsByDay } from "@/lib/domain";
import type { OpenSlot } from "@/lib/queries";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// day keys look like "2026-12-3" (same as toDayKey in domain.ts)
function parseDayKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return { year: y, month: m - 1, date: d };
}

function dayKey(year: number, month: number, date: number) {
  return `${year}-${month + 1}-${date}`;
}

// Month calendar: days with open times get a blue dot. Pick a day, then a time, then your details.
export function BookingCalendar({
  slots,
  defaultName,
  defaultEmail,
}: {
  slots: OpenSlot[];
  defaultName: string;
  defaultEmail: string;
}) {
  const days = groupSlotsByDay(slots);
  const first = days.length > 0 ? parseDayKey(days[0].day) : null;
  const last = days.length > 0 ? parseDayKey(days[days.length - 1].day) : null;

  const [view, setView] = useState({ year: first?.year ?? 0, month: first?.month ?? 0 });
  const [day, setDay] = useState(days[0]?.day ?? "");
  const [slotId, setSlotId] = useState("");
  const [state, formAction, pending] = useActionState<BookingFormState | null, FormData>(
    createBooking,
    null,
  );

  if (days.length === 0 || !first || !last) {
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

  // only let them flip between months that actually have open times
  const viewIndex = view.year * 12 + view.month;
  const canGoBack = viewIndex > first.year * 12 + first.month;
  const canGoForward = viewIndex < last.year * 12 + last.month;

  function changeMonth(step: number) {
    const next = viewIndex + step;
    setView({ year: Math.floor(next / 12), month: next % 12 });
  }

  // blank cells first so the 1st lands on the right weekday
  const startWeekday = new Date(view.year, view.month, 1).getDay();
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const selected = days.find((d) => d.day === day);
  const times = selected?.slots ?? [];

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

      <div className="mb-6 rounded-card border-2 border-line bg-bg p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            disabled={!canGoBack}
            aria-label="Previous month"
            className="min-h-touch w-11 rounded-control border-2 border-line font-bold disabled:opacity-30"
          >
            ‹
          </button>
          <div className="text-[1.15em] font-bold">{monthLabel}</div>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            disabled={!canGoForward}
            aria-label="Next month"
            className="min-h-touch w-11 rounded-control border-2 border-line font-bold disabled:opacity-30"
          >
            ›
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1 text-[0.85em] font-semibold text-muted">
              {w}
            </div>
          ))}

          {cells.map((date, i) => {
            if (date === null) return <div key={`blank-${i}`} />;

            const key = dayKey(view.year, view.month, date);
            const open = days.some((d) => d.day === key);
            const isSelected = key === day;

            return (
              <button
                key={key}
                type="button"
                disabled={!open}
                onClick={() => {
                  setDay(key);
                  setSlotId("");
                }}
                aria-pressed={isSelected}
                aria-label={open ? `${monthLabel.split(" ")[0]} ${date}, has open times` : undefined}
                className={cn(
                  "flex min-h-touch flex-col items-center justify-center rounded-control py-1.5",
                  isSelected && "bg-accent font-bold text-white",
                  !isSelected && open && "font-bold hover:bg-accent-soft",
                  !open && "text-muted opacity-50",
                )}
              >
                <span>{date}</span>
                {/* the blue dot = this day has open times */}
                <span
                  className={cn(
                    "mt-0.5 h-1.5 w-1.5 rounded-full",
                    open ? (isSelected ? "bg-white" : "bg-accent") : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="m-0 mb-3 text-[1.3em]">
        2. Pick a time{selected ? ` on ${selected.slots[0].dayLabel}` : ""}
      </h2>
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
