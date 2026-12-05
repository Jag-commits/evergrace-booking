import { prisma } from "./db";
import { formatMeetingTime } from "./domain";
import { sendEmail } from "./mail";

// Observer pattern, same idea as our Java sketch (BookingObserver.java).
// confirmBooking() is the subject. It just calls notifyObservers() and doesn't
// know what each observer actually does.

export type ConfirmedBooking = {
  id: string;
  name: string;
  email: string;
  startsAt: Date;
  minutes: number;
  hostEmail: string | null;
};

// In Java this was an interface. Here any function with this shape counts as an observer.
export type BookingObserver = (booking: ConfirmedBooking) => Promise<void>;

// Was ConfirmationEmailObserver in Java. Sends the "you're booked" email to the user.
export const sendBookedEmail: BookingObserver = async (booking) => {
  await sendEmail({
    to: booking.email,
    subject: "Your EverGrace call is booked",
    text: [
      `Hi ${booking.name},`,
      "",
      `You're booked for a ${booking.minutes} minute call with our team on ${formatMeetingTime(booking.startsAt)}.`,
      "We'll walk you through Premium and answer any questions you have.",
      "",
      "See you then!",
    ].join("\n"),
  });
};

// Was StaffNotificationObserver in Java. Tells the host, or every admin if the slot has no host.
export const notifyStaff: BookingObserver = async (booking) => {
  let staffEmails: string[] = [];
  if (booking.hostEmail) {
    staffEmails = [booking.hostEmail];
  } else {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { email: true } });
    staffEmails = admins.map((a) => a.email);
  }

  for (const to of staffEmails) {
    await sendEmail({
      to,
      subject: "New sales call booked",
      text: `${booking.name} (${booking.email}) booked a call for ${formatMeetingTime(booking.startsAt)}.`,
    });
  }
};

// The list of observers. To add a new reaction, write a function and add it here.
export const bookingObservers: BookingObserver[] = [sendBookedEmail, notifyStaff];

// Tells every observer. allSettled is the TypeScript version of the try/catch in our Java loop,
// so if one fails (like sendEmail with no try/catch) the others still run.
// Returns how many failed so the caller can log it.
export async function notifyObservers(
  booking: ConfirmedBooking,
  observers: BookingObserver[] = bookingObservers,
): Promise<number> {
  const results = await Promise.allSettled(observers.map((observer) => observer(booking)));
  let failed = 0;
  for (const result of results) {
    if (result.status === "rejected") {
      failed++;
      console.error("Booking observer failed:", result.reason);
    }
  }
  return failed;
}
