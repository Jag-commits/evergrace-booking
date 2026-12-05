"use server";

import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { getViewer, hashToken, normalizeEmail, requireAdmin } from "@/lib/auth";
import { notifyObservers } from "@/lib/booking-observers";
import { prisma } from "@/lib/db";
import {
  formatMeetingTime,
  hasTooManyBookings,
  isBookingActive,
  isBookingExpired,
  isRateLimited,
  isSlotAvailable,
  MAX_BOOKINGS_PER_EMAIL,
  PENDING_MINUTES,
  pendingExpiry,
} from "@/lib/domain";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/mail";
import { bookingSchema, meetingSlotSchema } from "@/lib/validation";

import type { AdminResult } from "./admin";

export type BookingFormState = {
  ok: boolean;
  message?: string;
  devUrl?: string; // local mode only, same idea as the magic link
  fieldErrors?: Record<string, string>;
};

// refresh the calendar too so the taken time disappears
function slotTaken(): BookingFormState {
  revalidatePath("/book");
  return { ok: false, message: "Sorry, someone just booked that time. Please pick a different one." };
}

async function getIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local";
}

// ---------------------------------------------------------------------------
// Visitors / members
// ---------------------------------------------------------------------------

// Saves the booking as PENDING and emails a confirm link.
// The countermeasure checks (rate limit + per-email limit) run before anything is saved.
export async function createBooking(
  _prev: BookingFormState | null,
  formData: FormData,
): Promise<BookingFormState> {
  const parsed = bookingSchema.safeParse({
    slotId: formData.get("slotId"),
    name: formData.get("name"),
    email: formData.get("email"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0])] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const { slotId, name } = parsed.data;
  const email = normalizeEmail(parsed.data.email);
  const now = new Date();

  // Countermeasure 1: limit attempts per IP. We save the attempt first so spamming still counts.
  const ip = await getIp();
  await prisma.bookingAttempt.create({ data: { ip, email } });
  const hourAgo = new Date(now.getTime() - 60 * 60_000);
  const attempts = await prisma.bookingAttempt.count({ where: { ip, createdAt: { gte: hourAgo } } });
  if (isRateLimited(attempts)) {
    return {
      ok: false,
      message: "Too many booking attempts from your connection. Please try again in an hour.",
    };
  }

  // Countermeasure 2: one email can only hold a couple of upcoming calls.
  const upcoming = await prisma.booking.findMany({
    where: { email, slot: { startsAt: { gt: now } } },
  });
  const active = upcoming.filter((b) => isBookingActive(b, now)).length;
  if (hasTooManyBookings(active)) {
    return {
      ok: false,
      message: `This email already has ${MAX_BOOKINGS_PER_EMAIL} upcoming calls booked. That's the limit for now.`,
    };
  }

  const slot = await prisma.meetingSlot.findUnique({ where: { id: slotId }, include: { booking: true } });
  if (!slot) return { ok: false, message: "That time doesn't exist anymore. Please pick another." };
  if (!isSlotAvailable(slot, now)) return slotTaken();

  // If an old pending booking expired, clear it so the slot can be reused.
  if (slot.booking) {
    await prisma.booking.deleteMany({
      where: { id: slot.booking.id, status: "PENDING", expiresAt: { lt: now } },
    });
  }

  const viewer = await getViewer();
  const token = randomBytes(32).toString("hex");
  let bookingId: string;
  try {
    const booking = await prisma.booking.create({
      data: {
        slotId,
        userId: viewer?.id ?? null,
        name,
        email,
        tokenHash: hashToken(token),
        expiresAt: pendingExpiry(now),
      },
    });
    bookingId = booking.id;
  } catch (error) {
    // P2002 = the @unique on slotId failed, so someone beat us to it by a split second
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return slotTaken();
    }
    throw error;
  }

  const url = `${env.appUrl}/book/confirm?token=${token}`;
  let delivered = false;
  try {
    const result = await sendEmail({
      to: email,
      subject: "Please confirm your EverGrace call",
      text: [
        `Hi ${name},`,
        "",
        `You asked for a call on ${formatMeetingTime(slot.startsAt)}.`,
        `Open this link within ${PENDING_MINUTES} minutes to confirm it, or the time goes back on the calendar:`,
        url,
      ].join("\n"),
    });
    delivered = result.delivered;
  } catch (error) {
    // no email means they can never confirm, so let the slot go right away
    console.error("Booking email failed:", error);
    await prisma.booking.delete({ where: { id: bookingId } });
    return { ok: false, message: "We couldn't send the confirmation email. Please try again later." };
  }

  revalidatePath("/book");
  revalidatePath("/admin/meetings");
  return {
    ok: true,
    message: delivered
      ? `Almost done! We sent a confirm link to ${email}. Click it within ${PENDING_MINUTES} minutes to lock in your time.`
      : `Local mode: no email was sent. Use the link below to confirm your call (it expires in ${PENDING_MINUTES} minutes).`,
    devUrl: process.env.NODE_ENV === "production" ? undefined : url,
  };
}

// The subject in our Observer pattern. Flips PENDING -> BOOKED and then tells the observers.
// It doesn't send any emails itself.
export async function confirmBooking(
  _prev: BookingFormState | null,
  formData: FormData,
): Promise<BookingFormState> {
  const token = String(formData.get("token") ?? "");
  if (!token) return { ok: false, message: "This confirm link is missing its code." };

  const booking = await prisma.booking.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { slot: { include: { host: true } } },
  });
  if (!booking) {
    return { ok: false, message: "We couldn't find this booking. It may have expired and been released." };
  }
  if (booking.status === "BOOKED") {
    return { ok: true, message: `You're already booked for ${formatMeetingTime(booking.slot.startsAt)}.` };
  }
  if (isBookingExpired(booking)) {
    await prisma.booking.deleteMany({ where: { id: booking.id, status: "PENDING" } });
    revalidatePath("/book");
    return { ok: false, message: "This link expired, so the time went back on the calendar. Please book again." };
  }

  // the status check in the where stops a double click from confirming (and emailing) twice
  const updated = await prisma.booking.updateMany({
    where: { id: booking.id, status: "PENDING" },
    data: { status: "BOOKED" },
  });
  if (updated.count === 0) {
    return { ok: true, message: `You're already booked for ${formatMeetingTime(booking.slot.startsAt)}.` };
  }

  await notifyObservers({
    id: booking.id,
    name: booking.name,
    email: booking.email,
    startsAt: booking.slot.startsAt,
    minutes: booking.slot.minutes,
    hostEmail: booking.slot.host?.email ?? null,
  });

  revalidatePath("/book");
  revalidatePath("/admin/meetings");
  return {
    ok: true,
    message: `You're booked for ${formatMeetingTime(booking.slot.startsAt)}. We've emailed you the details.`,
  };
}

// ---------------------------------------------------------------------------
// Staff (every one checks requireAdmin, not just the page)
// ---------------------------------------------------------------------------

export async function publishSlot(input: unknown): Promise<AdminResult> {
  const viewer = await requireAdmin();
  const parsed = meetingSlotSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const { date, time, minutes } = parsed.data;
  const startsAt = new Date(`${date}T${time}:00`);
  if (Number.isNaN(startsAt.getTime())) return { ok: false, message: "That date doesn't look right." };
  if (startsAt <= new Date()) return { ok: false, message: "Pick a time in the future." };

  const clash = await prisma.meetingSlot.findFirst({ where: { startsAt, hostId: viewer.id } });
  if (clash) return { ok: false, message: "You already have a slot at that time." };

  await prisma.meetingSlot.create({ data: { startsAt, minutes, hostId: viewer.id } });
  revalidatePath("/book");
  revalidatePath("/admin/meetings");
  return { ok: true, message: `Opened ${formatMeetingTime(startsAt)}.` };
}

// Deleting a slot deletes its booking too (onDelete: Cascade, the composition).
export async function deleteSlot(slotId: string): Promise<AdminResult> {
  await requireAdmin();
  const result = await prisma.meetingSlot.deleteMany({ where: { id: slotId } });
  if (result.count === 0) return { ok: false, message: "That slot is already gone." };

  revalidatePath("/book");
  revalidatePath("/admin/meetings");
  return { ok: true, message: "Slot removed." };
}

// Handy for demos, wipes the rate limit history.
export async function clearBookingAttempts(): Promise<AdminResult> {
  await requireAdmin();
  const result = await prisma.bookingAttempt.deleteMany({});
  revalidatePath("/admin/meetings");
  return { ok: true, message: `Cleared ${result.count} booking attempt(s).` };
}
