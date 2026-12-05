"use client";

import { useState, useTransition } from "react";

import { clearBookingAttempts, deleteSlot, publishSlot } from "@/actions/bookings";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { useDataRefresh } from "@/components/admin/use-data-refresh";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import type { AdminSlotRow } from "@/lib/queries";

// Staff side: open up times and see who booked what.
export function MeetingSlotManager({ slots }: { slots: AdminSlotRow[] }) {
  const refresh = useDataRefresh();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onPublish(formData: FormData) {
    startTransition(async () => {
      const result = await publishSlot({
        date: formData.get("date"),
        time: formData.get("time"),
        minutes: formData.get("minutes"),
      });
      setMessage(result.message ?? null);
      if (result.ok) refresh();
    });
  }

  function onClearAttempts() {
    startTransition(async () => {
      const result = await clearBookingAttempts();
      setMessage(result.message ?? null);
    });
  }

  return (
    <div className="grid gap-6">
      <Card>
        <h2 className="m-0 mb-1 text-[1.4em]">Open a time</h2>
        <p className="m-0 mb-5 text-muted">Visitors and members can book any open time on the Book a call page.</p>

        {/* onSubmit instead of action= so the form doesn't clear itself.
            Staff usually open a few times on the same day in a row. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onPublish(new FormData(e.currentTarget));
          }}
          className="flex flex-wrap items-end gap-4"
        >
          <Field label="Date" htmlFor="date">
            <Input id="date" name="date" type="date" required />
          </Field>
          <Field label="Time" htmlFor="time">
            <Input id="time" name="time" type="time" required />
          </Field>
          <Field label="Length" htmlFor="minutes">
            <Select id="minutes" name="minutes" defaultValue="30">
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="45">45 min</option>
              <option value="60">60 min</option>
            </Select>
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Open this time"}
          </Button>
        </form>

        {message ? (
          <p className="m-0 mt-4 font-semibold" role="status">
            {message}
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="m-0 text-[1.4em]">Upcoming times</h2>
          <Button variant="outline" size="sm" onClick={onClearAttempts} disabled={pending}>
            Reset booking rate limits
          </Button>
        </div>

        {slots.length === 0 ? (
          <p className="m-0 text-muted">No times opened yet.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-line">
                <th className="py-2 pr-4">When</th>
                <th className="py-2 pr-4">Host</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Booked by</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.id} className="border-b border-line">
                  <td className="py-3 pr-4">
                    {slot.when} <span className="text-muted">({slot.minutes} min)</span>
                  </td>
                  <td className="py-3 pr-4">{slot.host ?? <span className="text-muted">No host</span>}</td>
                  <td className="py-3 pr-4 font-bold">{slot.state}</td>
                  <td className="py-3 pr-4">{slot.bookedBy ?? "—"}</td>
                  <td className="py-3 text-right">
                    <ConfirmButton
                      label="Remove"
                      title="Remove this time?"
                      description={
                        slot.bookedBy
                          ? `This also cancels the booking for ${slot.bookedBy}.`
                          : "It will disappear from the calendar."
                      }
                      confirmLabel="Remove"
                      onConfirm={async () => {
                        const result = await deleteSlot(slot.id);
                        if (result.ok) refresh();
                        return result;
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
