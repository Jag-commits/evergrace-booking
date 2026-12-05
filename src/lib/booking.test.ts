import { describe, expect, it } from "vitest";

import { notifyObservers, type BookingObserver, type ConfirmedBooking } from "./booking-observers";
import {
  groupSlotsByDay,
  hasTooManyBookings,
  isBookingActive,
  isBookingExpired,
  isRateLimited,
  isSlotAvailable,
  MAX_ATTEMPTS_PER_HOUR,
  MAX_BOOKINGS_PER_EMAIL,
  PENDING_MINUTES,
  pendingExpiry,
} from "./domain";

// Tests for the sales meeting booking rules (final-project/business-rules.md).

const now = new Date("2026-12-07T09:00:00");
const later = new Date("2026-12-07T10:00:00");
const earlier = new Date("2026-12-07T08:00:00");

describe("isSlotAvailable", () => {
  it("is open when it's in the future and nobody booked it", () => {
    expect(isSlotAvailable({ startsAt: later, booking: null }, now)).toBe(true);
  });

  it("is closed once the time has passed", () => {
    expect(isSlotAvailable({ startsAt: earlier, booking: null }, now)).toBe(false);
  });

  it("is closed while someone is waiting to confirm", () => {
    const booking = { status: "PENDING", expiresAt: later };
    expect(isSlotAvailable({ startsAt: later, booking }, now)).toBe(false);
  });

  it("is closed when it's booked", () => {
    const booking = { status: "BOOKED", expiresAt: earlier };
    expect(isSlotAvailable({ startsAt: later, booking }, now)).toBe(false);
  });

  it("opens back up when a pending booking expires", () => {
    const booking = { status: "PENDING", expiresAt: earlier };
    expect(isSlotAvailable({ startsAt: later, booking }, now)).toBe(true);
  });
});

describe("booking expiry", () => {
  it("only pending bookings can expire", () => {
    expect(isBookingExpired({ status: "PENDING", expiresAt: earlier }, now)).toBe(true);
    expect(isBookingExpired({ status: "BOOKED", expiresAt: earlier }, now)).toBe(false);
    expect(isBookingActive({ status: "BOOKED", expiresAt: earlier }, now)).toBe(true);
  });

  it("gives people PENDING_MINUTES to confirm", () => {
    const expires = pendingExpiry(now);
    expect(expires.getTime() - now.getTime()).toBe(PENDING_MINUTES * 60_000);
  });
});

describe("countermeasure limits", () => {
  it("allows up to the max attempts per hour, then blocks", () => {
    expect(isRateLimited(MAX_ATTEMPTS_PER_HOUR)).toBe(false);
    expect(isRateLimited(MAX_ATTEMPTS_PER_HOUR + 1)).toBe(true);
  });

  it("stops one email from holding too many calls", () => {
    expect(hasTooManyBookings(MAX_BOOKINGS_PER_EMAIL - 1)).toBe(false);
    expect(hasTooManyBookings(MAX_BOOKINGS_PER_EMAIL)).toBe(true);
  });
});

describe("groupSlotsByDay", () => {
  it("puts slots on the same day together, in order", () => {
    const groups = groupSlotsByDay([
      { id: "a", day: "2026-12-7" },
      { id: "b", day: "2026-12-7" },
      { id: "c", day: "2026-12-8" },
    ]);
    expect(groups.map((g) => g.day)).toEqual(["2026-12-7", "2026-12-8"]);
    expect(groups[0].slots.map((s) => s.id)).toEqual(["a", "b"]);
  });
});

describe("notifyObservers (Observer pattern)", () => {
  const booking: ConfirmedBooking = {
    id: "b1",
    name: "Jane",
    email: "jane@example.com",
    startsAt: later,
    minutes: 30,
    hostEmail: null,
  };

  it("tells every observer", async () => {
    const seen: string[] = [];
    const first: BookingObserver = async (b) => {
      seen.push(`first ${b.id}`);
    };
    const second: BookingObserver = async (b) => {
      seen.push(`second ${b.id}`);
    };

    const failed = await notifyObservers(booking, [first, second]);
    expect(failed).toBe(0);
    expect(seen).toEqual(["first b1", "second b1"]);
  });

  it("keeps going when one observer fails", async () => {
    let staffNotified = false;
    const brokenEmail: BookingObserver = async () => {
      throw new Error("SMTP server is down");
    };
    const staff: BookingObserver = async () => {
      staffNotified = true;
    };

    const failed = await notifyObservers(booking, [brokenEmail, staff]);
    expect(failed).toBe(1);
    expect(staffNotified).toBe(true);
  });
});
