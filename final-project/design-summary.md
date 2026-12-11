# Design Summary

## 1. Final UML relationships

The UML we made follows the same questions that were used in Mini-Project 2:

- Is it an "is-a" relationship?
- Does the part make sense without the whole?
- Can the part exist alone?
    - Otherwise it's an association

|Relationship|Type|Multiplicity|How it's enforced in `prisma/schema.prisma`|
|---|---|---|---|
|User (staff) to MeetingSlot|Aggregation|User 0..1 to 0..* MeetingSlot|`MeetingSlot.hostId String?` with `onDelete: SetNull`. If the staff account is deleted, the slot stays but has no host.|
|MeetingSlot to Booking|Composition|MeetingSlot 1 to 0..1 Booking|`Booking.slotId String @unique` with `onDelete: Cascade`. The `@unique` is the "0..1", so the database itself blocks double-booking. Deleting a slot deletes its booking.|
|User (booker) to Booking|Association|User 0..1 to 0..* Booking|`Booking.userId String?` with `onDelete: SetNull`. It's empty (null) for visitors.|
|Staff and User|Role-based authorization|-|Staff members use `User.role = "ADMIN"`, checked with `requireAdmin()`. There's no `Staff` subclass.|
|BookingAttempt|Stand-alone|-|It has its own table with an `(ip, createdAt)` index so counting the last hour is fast.|

### What changed since Mini-Project 2

1. `BookingService` isn't a class anymore and we split it up into different layers of the EverGrace architecture.: `getOpenSlots()`: `- src/lib/queries.ts` `publishSlot()`, `createBooking()`, `confirmBooking()`:  
    - Server Actions in `src/actions/bookings.ts` `isRateLimited()`: - We moved the `isRateLimited()` function to `src/lib/domain.ts`. We did this so that the function could take in the number of atempts made in the last hour instead of receiving `(ipAddress, email)`. We did this so that the database operations would remain outside of the domain rule, so that the Server Actions could handle the counting.
2. We moved the `isAvailabel()` and `isExpired()` functions out of the models so that the Prisma models would only hold the data. These functions then became plain functions in `domain.ts: isSlotAvailable(slot)` and `isBookingExpired(booking)` which not only moves them out of the data, it also makes them easier to unit test.
3. `sendConfirmationEmail()` and `notifyStaff()` become observers like mentioned in Mini-Project 2 Step 4.
4. What we added after working with the real database:
    - We added the functions `deleteSlot` and `getAdminSlots()` instead of only letting staff members use `publishing` like in Mini-Project 2. We made it so that staff can now see and remove meeting times.
    - We added `Booking.name` and `Booking.email` since visitors don't have accounts, therefore they won't have a `User` row to automatically grab their name and email.
    - `MeetingSlot.minutes` (changed from `durationMinutes` in Mini-Project 2).
    - To match the other enum in EverGrace so it was consisitent with the codebase, we made `status` a string that is (`PENDING` / `BOOKED`). Now, the project stores the enums as strings and then check them in code.
5. Originally both bookings and attempts counted in Mini-Project 2 for the per-email limits. But now, per-email limits count the bookings only. `isRateLimited(ip,email)` originally was going to count the attempts for both the email and IP. We kept the 3 attempts per IP address and for email, we count the upcoming bookings with a maximum of 2. If we counted attempts per email, an attacker could lock a real person out just by typing in their email many times.
6. Expired bookings count as open right away (`isSlotAvailable`) and gets deleted when someone else books that slot or clicks the old link. The nightly cron job (`src/app/api/cron/recompute-status/route.ts`) clears whatever is left and attempted rows older than a day.

## 2. Design pattern: Observer

Two things must happen when a booking is confirmed: the person who booked gets and email and the staff are notified. If `confirmBooking()` called them both, it would be responsible and need to know every reaction (Email, SMS and so on). Additionally `sendEmail()` in `src/lib/mail.ts` has no try/catch block so if it meets an error, `confirmBooking()` is then stopped alongside the staff notification. This is why the Observer pattern is needed.

|Role|Java (From Mini-Project 2)|TypeScript (final)|File|
|---|---|---|---|
|Observer interface|`BookingObserver`|`type BookingObserver = (booking: ConfirmedBooking) => Promise<void>`|`src/lib/booking-observers.ts`|
|Concrete observer|`ConfirmationEmailObserver`|`sendBookedEmail`|`src/lib/booking-observers.ts`|
|Concrete observer|`StaffNotificationObserver`|`notifyStaff`|`src/lib/booking-observers.ts`|
|Observer list|`List<BookingObserver>` + `addObserver()`|`const bookingObservers = [sendBookedEmail, notifyStaff]`|`src/lib/booking-observers.ts`|
|Notify loop|`for` loop with try/catch|`notifyObservers()` using `Promise.allSettled`|`src/lib/booking-observers.ts`|
|Subject|`BookingService.confirmBooking()`|`confirmBooking()` Server Action|`src/actions/bookings.ts`|
|Data passed|`Booking`|`ConfirmedBooking`|`src/lib/booking-observers.ts`|
|**What changed when we moved from Java to TypeScript:**||||

- Both observers are simple functions, and the “interface” is a function type because TypeScript does not require a class to implement an interface, any function with the right shape already counts as an observer.
- `addObserver()` and `removeObserver()` have been removed because the list never changes while the app runs. Adding a new reaction just adds another function.
- The Java's try/catch loop becomes `Promise.allSettled` which waits for the invoked observers to all finish even if one fails. Meaning an email notification doesn't prevent the other observer from running
- `notifyObservers()` takes the list as a parameter while it using the real list by default. Letting tests pass in fake observers including one that throws an error without sending real email.
- Before notifying, the subject changes the status with `updateMany(where status = PENDING)`. Without this status check, two confirmation requests could potentially process the same booking. Updating the status only when it is still PENDING prevents the second request from confirming it again.
## 3. Countermeasure

**Misuse case (MP1 Step 5):** A malicious agent can flood the public booking page with fake appointments so people don't get any booking times available

| Misuse                             | Countermeasure                                                                                                          | Where                                                      | Function                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Abusing the booking attempts       | Rate limit: more than 3 attempts per IP per hour are rejected.                                                          | `src/actions/bookings.ts` (rule in `src/lib/domain.ts`)    | `createBooking()` → `isRateLimited()`                                         |
| Spamming booking through one email | Per-email limit: max 2 upcoming bookings per email, lower-cased first                                                   | `src/actions/bookings.ts` (rule in `src/lib/domain.ts`)    | `createBooking()` → `hasTooManyBookings()`, `normalizeEmail()`                |
| Identity theft                     | Email verification: booking is `PENDING` for 15 minutes until the emailed link is used, otherwise the slot frees itself | `src/actions/bookings.ts`, `src/app/book/confirm/page.tsx` | `createBooking()`, `confirmBooking()`, `isBookingExpired()`                   |
| Double-booking                     | No double-booking even under a race                                                                                     | `prisma/schema.prisma`                                     | `Booking.slotId @unique`, caught as `P2002` in `createBooking()`              |
| Invalid Input                      | Input validation                                                                                                        | `src/lib/validation.ts`                                    | `bookingSchema`, `meetingSlotSchema`                                          |
| User posing as staff               | Only staff can publish/remove times                                                                                     | `src/actions/bookings.ts`                                  | `requireAdmin()` in `publishSlot()`, `deleteSlot()`, `clearBookingAttempts()` |


As mentioned is Mini-Project 1, the rate limit and the email check is ran before the booking is saved to minimize the risk of a malicious agent succeeding (like breaking the website by spamming booking attempts or taking over multiple bookings through one email). 

There are limits to the design however. The IP can only be trusted behind a proxy that sets it like Vercel. A malicious actor with many IPs and throwaway emails can still brute force the misuses. A CAPTCHA (from Mini-Project 1) would be the next misuse countermeasure
