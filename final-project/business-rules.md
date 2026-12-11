# Business Rules


### Rule #1: Only Staff Can Open or Remove Meeting Times

- No one but users with the Admin role (Staff) can publish or remove time slots.

| **#** | **Given**                                | **When**                                                                     | **Then**                                                                                        |
| ----- | ---------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1.1   | Signed in as Admin                       | A date/time slot is picked in the Admin -> Meetings panel                    | The time slot is opened and appears on the booking page                                         |
| 1.2   | Signed in as Admin                       | A date/time slot is picked that has already passed                           | Error message "Pick a time in the future" shows and no new time slot is opened                  |
| 1.3   | Signed in as a normal User/not signed in | Acess Admin -> Meetings panel is attempted/direct function call is attempted | User is redirected to login or dashboard/error is thrown: "Administrator access required" via requireAdmin() |

### Rule #2: The Calendar Can Only Show Open Time Slots

- A time slot is open only if there is no bookin/an expired pending booking and the date has not passed yet.

| **#** | **Given**                                          | **When**                      | **Then**                                                                                                   |
| ----- | -------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 2.1   | A time slot is at a future date and has no booking | The calendar component loads  | The time slot is shown to the user                                                                         |
| 2.2   | A time slot's date has passed                      | The calendar component loads  | The time slot is not shown                                                                                 |
| 2.3   | A time slot has a pending booking/booked booking   | The calendar component loads  | The time slot is not shown                                                                                 |
| 2.4   | A pending booking in a time slot is expired        | The calendar component loads  | The time slot is shown to the user                                                                         |
| 2.5   | No open slots are available                        | A user opens the booking page | Message "There are no open times right now…" is displayed along with a contact email address                 |
| 2.6   | There is a failure to load the open slots          | A user opens the booking page | Error message "Couldn't load the calendar. Please try again later." is displayed along with a retry button |

### Rule #3: Double-Booking is Not Allowed

- Any time slot can only hold one booking (also enforced by the database).

| **#** | **Given**                                                                      | **When**                                                                                  | **Then**                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1   | Two users have the same time slot and are about to book it                     | The first user books the slot, after which the second user attempts to book the same slot | Message "Sorry, someone just booked that time…" is displayed to the second user, and that slot is removed from the calendar                   |
| 3.2   | Two separate requests for the same time slot reach the server at the same time | The requests try to book the same time slot at the same time                              | The database rejects one request (booking slot is unique), and the rejected user receives the "Sorry, someone just booked that time…" message |


### Rule #4: Bookings Begin as Pending and Must Be Confirmed Via Email

- New bookings are labeled as `PENDING`, and hold the slot for 15 minutes. A link is emailed to the user who made the booking and must be opened and verified. If this does not happen in 15 minutes, the slot will go back onto the calendar.

| **#** | **Given**                                           | **When**                                                               | **Then**                                                                                    |
| ----- | --------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 4.1   | User picks a time slot and enters valid credentials | "Book This Call" button is pressed                                     | A booking with flag `PENDING` is saved and a confirmation link is emailed to the user       |
| 4.2   | A user has a pending booking                        | The link is opened and the confirm button is pressed within 15 minutes | The booking is updated to be `BOOKED` and the user is shown a "You're booked for …" message |
| 4.3   | A user's pending booking is 15 minutes or older     | The link is opened and confirm is pressed                                                     | The user is shown a "This link expired..." message and the booking is deleted               |
| 4.4   | A user's booking is already confirmed               | The link is opened again or is accidentally double clicked             | The user is shown a "You're already booked…" message and no second email gets sent          |
| 4.5   | The link's token is incorrect or missing            | The link is opened                                                     | The user is shown a "We couldn't find this booking…" message                                |
| 4.6   | There is a problem sending the confirmation email   | "Book" button is pressed                                               | The pending booking is deleted and the user is prompted to try again later                  |

### Rule #5: Confirming Bookings Notifies Both Parties, Failures Don't Affect Others

- When a user confirms a successful booking, the host of the time slot (or all admins if there is no specified host) is notified. If either of the notifications fail, the other will still occur and the booking is still confirmed.

| **#** | **Given**                          | **When**                 | **Then**                                                                                                 |
| ----- | ---------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| 5.1   | A booking with `PENDING` status    | The booking is confirmed | Both `sendBookedEmail` and `notifyStaff `observers run                                                   |
| 5.2   | The email observer throws an error | A booking is confirmed   | The `notifyStaff` observer runs, the booking is stil confirmed, and the email observer's error is logged |
| 5.3   | The time slot has no host          | A booking is confirmed   | Every staff member with the Admin role receives the staff email notification                             |

### Rule #6: Booking Requests Will Be Rate Limited Per IP Address

- If the system receives more than 3 attempts to book a time slot from the same IP address in one hour, subsequent requests are rejected. Failed booking attempts still count towards this total.

| **#** | **Given**                                                       | **When**                                                | **Then**                                                                                                                |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 6.1   | A user has made 3 booking attempts within an hour               | The user attempts to make a 4th                         | The user is shown "Too many booking attempts from your connection. Please try again in an hour" and no booking is saved |
| 6.2   | At least an hour has passed since the user's 4th failed attempt | The user attempts to make another booking               | The booking is successful                                                                                               |
| 6.3   | The user is staff with the Admin role                           | The user presses the "Reset booking rate limits" button | All attempt history is cleared                                                                          |

### Rule #7: Bookings Are Limited to 2 Per Email Address

- A single email address can book at most 2 bookings (successfully booked or pending). E-mail addresses are shifted to lowercase before storage to prevent alternate capitalization as a workaround.

| **#** | **Given**                                                                             | **When**                                     | **Then**                                                                                   |
| ----- | ------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 7.1   | Example user email `user@example.com` holds 2 bookings                                | The user attempts to book a 3rd time slot    | The user is shown "This email already has 2 upcoming calls booked…" and no booking is made |
| 7.2   | User still holds 2 bookings and tries again, capitalizing email as `USER@example.com` | The user attempts to book with the new email | The same message is displayed and no new booking is made                                   |

### Rule #8: An Account is Not Required to Book

- Users can choose to book a meeting without an account and instead just use their name and e-mail

| **#** | **Given**                                         | **When**                        | **Then**                                                                                                     |
| ----- | ------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 8.1   | A user is a visitor (not signed in to an account) | The user books with their name  | The booking is successful, leaving the `userID` field of the booking blank                                   |
| 8.2   | A user is signed in to an account                 | The user opens the booking page | The user's credentials are pre-filled in, and any bookings made will be linked to their account via `userID` |

### Rule #9: The System Rejects Bad Input Before Saving

- To reduce errors and bad data entering the database, bad/mismatched/empty data is rejected before it gets passed in.

| **#** | **Given**                                                                           | **When**                         | **Then**                                                         |
| ----- | ----------------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| 9.1   | The user didn't select a time for their booking                                     | The user attempts to book a slot | The user is shown "Pick a time first." and can retry             |
| 9.2   | The user enters a 1 character long name or their email is not a valid email address | The user attempts to book a slot | The associated field that has the error displays an error mesage |

### Rule #10: When Slots Are Removed, Bookings Are Removed. When Hosts Are Removed, Slots Are Not Removed.

- Given the composite and aggregate natures of the time slots, when certain other items are removed, they may or may not have an impact on the time slots themselves.

| **#** | **Given**                              | **When**                       | **Then**                                                                  |
| ----- | -------------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| 10.1  | A time slot holds a booking            | An admin deletes the time slot | A confirm dialog warns the admin, and the held booking is deleted as well |
| 10.2  | A staff account is hosting a time slot | An admin deletes that host     | The time slot does not get deleted, and the host gets set to null         |
