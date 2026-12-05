import type { Metadata } from "next";

import { MeetingSlotManager } from "@/components/admin/meeting-slot-manager";
import { requireAdmin } from "@/lib/auth";
import { getAdminSlots } from "@/lib/queries";

export const metadata: Metadata = { title: "Meetings" };

export default async function AdminMeetingsPage() {
  await requireAdmin();
  const slots = await getAdminSlots();

  return <MeetingSlotManager slots={slots} />;
}
