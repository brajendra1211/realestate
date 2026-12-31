import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { generateBookingCode } from "@/lib/codes";
import { createFreeDispatchForEscalation } from "@/lib/dispatch";
import { scheduleAppointmentReminder, cancelAppointmentReminder } from "@/lib/queues/reminderQueue";
import { sendPushToUser } from "@/lib/push";
import { partnerForListing } from "@/lib/booking";
import { isValidMobile, normalizePhone } from "@/lib/validators";

export class AppointmentServiceError extends Error {}

const FOLLOW_UP_DAYS = 3;
const MEETING_MAX_DAYS = 60;
/** A time picked a minute or two ago (picker only has minutes, phone clocks drift) is still accepted. */
const PAST_GRACE_MS = 10 * 60 * 1000;

/** Meeting times are always written in India time, whatever time zone the server runs in. */
export const meetingTime = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export type CreateAppointmentInput = {
  buyerId: string;
  agentId: string;
  masterPropertyId?: string | null;
  scheduledAt: Date;
};

// "Shared calendar slot booked between agent & customer for a site visit;
// both get reminders" — §3.7.
export async function createAppointment(input: CreateAppointmentInput) {
  if (input.scheduledAt.getTime() <= Date.now() - PAST_GRACE_MS) {
    throw new AppointmentServiceError("mustBeFuture");
  }

  const agent = await prisma.agentProfile.findUnique({
    where: { id: input.agentId },
    include: { user: { select: { id: true, phone: true, email: true } } },
  });
  if (!agent) throw new AppointmentServiceError("agentNotFound");

  const buyer = await prisma.user.findUnique({ where: { id: input.buyerId } });
  if (!buyer) throw new AppointmentServiceError("notFound");

  const appointment = await prisma.visitAppointment.create({
    data: {
      bookingCode: await generateBookingCode(),
      buyerId: input.buyerId,
      agentId: input.agentId,
      masterPropertyId: input.masterPropertyId || null,
      scheduledAt: input.scheduledAt,
    },
  });

  await scheduleAppointmentReminder(appointment.id, input.scheduledAt);

  const when = meetingTime(input.scheduledAt);
  await notifyUser(buyer, `Visit scheduled with ${agent.agentCode} on ${when}. Booking code: ${appointment.bookingCode}.`, "Visit scheduled");
  await tellPartner(agent.user, "Visit scheduled", `New visit scheduled with a customer on ${when}. Booking code: ${appointment.bookingCode}.`);

  return appointment;
}

async function tellPartner(user: { id: string; phone: string | null; email: string | null }, title: string, body: string) {
  await sendPushToUser(user.id, { title, body }, { type: "appointment" }).catch(() => {});
  await notifyUser(user, body, title).catch(() => {});
}

/**
 * A buyer asks to meet about a property (app, next to Book now). It goes to the property's partner and shows in their
 * Appointments. Choosing a time again for the same property moves the meeting instead of adding another one.
 */
export async function scheduleBuyerMeeting(input: { buyerId: string; listingId: string; scheduledAt: Date }) {
  const at = input.scheduledAt;
  if (!(at.getTime() > Date.now() - PAST_GRACE_MS)) throw new AppointmentServiceError("That time has already passed. Please choose a later time.");
  if (at.getTime() > Date.now() + MEETING_MAX_DAYS * 24 * 60 * 60 * 1000) {
    throw new AppointmentServiceError(`Choose a date within the next ${MEETING_MAX_DAYS} days.`);
  }
  const buyer = await prisma.user.findUnique({ where: { id: input.buyerId }, select: { name: true, phone: true } });
  if (!buyer) throw new AppointmentServiceError("Please sign in to schedule a meeting.");
  if (!isValidMobile(normalizePhone(buyer.phone ?? ""))) {
    throw new AppointmentServiceError("Add your mobile number to your profile first, then schedule.");
  }
  const listing = await prisma.agentListing.findUnique({ where: { id: input.listingId } });
  if (!listing || listing.isDelisted) throw new AppointmentServiceError("Property not found.");
  if (listing.isBooked) throw new AppointmentServiceError("This property is already booked.");
  const agentId = await partnerForListing(listing);
  if (!agentId) throw new AppointmentServiceError("No partner is on this property yet. Please contact us.");

  const existing = await prisma.visitAppointment.findFirst({
    where: { buyerId: input.buyerId, agentId, masterPropertyId: listing.masterPropertyId, status: "SCHEDULED" },
    include: { agent: { include: { user: { select: { id: true, phone: true, email: true } } } } },
  });
  if (!existing) {
    return createAppointment({ buyerId: input.buyerId, agentId, masterPropertyId: listing.masterPropertyId, scheduledAt: at });
  }
  const moved = await prisma.visitAppointment.update({ where: { id: existing.id }, data: { scheduledAt: at, reminderSentAt: null } });
  await cancelAppointmentReminder(existing.id);
  await scheduleAppointmentReminder(existing.id, at);
  await tellPartner(existing.agent.user, "Meeting time changed", `${buyer.name} moved the meeting to ${meetingTime(at)}. Booking code: ${existing.bookingCode}.`);
  return moved;
}

// BullMQ worker entry point (src/lib/queues/reminderQueue.ts). No-ops if the
// appointment was cancelled/completed before the reminder fired.
export async function sendAppointmentReminder(appointmentId: string) {
  const appointment = await prisma.visitAppointment.findUnique({
    where: { id: appointmentId },
    include: {
      buyer: { select: { id: true, phone: true, email: true } },
      agent: { include: { user: { select: { id: true, phone: true, email: true } } } },
    },
  });
  if (!appointment || appointment.status !== "SCHEDULED") return;

  const when = meetingTime(appointment.scheduledAt);
  await notifyUser(appointment.buyer, `Reminder: your visit is scheduled for ${when}.`, "Visit reminder");
  await notifyUser(appointment.agent.user, `Reminder: you have a visit scheduled for ${when}.`, "Visit reminder");

  await prisma.visitAppointment.update({ where: { id: appointmentId }, data: { reminderSentAt: new Date() } });
}

export async function markCompleted(appointmentId: string) {
  return prisma.visitAppointment.update({
    where: { id: appointmentId },
    data: {
      status: "COMPLETED",
      followUpDueAt: new Date(Date.now() + FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000),
    },
  });
}

export async function cancelAppointment(appointmentId: string) {
  await cancelAppointmentReminder(appointmentId);
  return prisma.visitAppointment.update({ where: { id: appointmentId }, data: { status: "CANCELLED" } });
}

// §3.7's no-show escalation: "if the agent doesn't show/respond on the
// scheduled visit, the customer can escalate to customer care, who
// broadcasts to 5-10 new nearby agents using the customer's existing
// unique booking code." Buyer-only, and only once the scheduled time has
// actually passed (can't flag a no-show for a visit that hasn't happened
// yet).
export async function markNoShow(appointmentId: string, buyerId: string) {
  const appointment = await prisma.visitAppointment.findUnique({
    where: { id: appointmentId },
    include: { masterProperty: true },
  });
  if (!appointment || appointment.buyerId !== buyerId) throw new AppointmentServiceError("notFound");
  if (appointment.status !== "SCHEDULED") throw new AppointmentServiceError("notScheduled");
  if (appointment.scheduledAt.getTime() > Date.now()) throw new AppointmentServiceError("notYetDue");
  if (!appointment.masterProperty) throw new AppointmentServiceError("noLocation");

  await cancelAppointmentReminder(appointmentId);
  const updated = await prisma.visitAppointment.update({
    where: { id: appointmentId },
    data: { status: "NO_SHOW" },
  });

  const escalation = await createFreeDispatchForEscalation(
    buyerId,
    appointment.masterProperty.latitude,
    appointment.masterProperty.longitude,
    appointment.agentId
  );

  return { appointment: updated, escalationDispatchId: escalation.id };
}

// `isDue` is computed here (not in the calling page component) so the
// buyer-dashboard Server Component never calls Date.now() itself — an
// impure call inside a component body, even a server one, breaks React's
// purity rule.
export async function getAppointmentsForBuyer(buyerId: string) {
  const appointments = await prisma.visitAppointment.findMany({
    where: { buyerId },
    include: {
      agent: { select: { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } },
      masterProperty: { select: { masterId: true, city: true, locality: true, listings: { orderBy: { createdAt: "asc" }, select: { agentId: true, title: true } } } },
    },
    orderBy: { scheduledAt: "desc" },
  });
  const now = Date.now();
  return appointments.map(({ masterProperty, ...appt }) => {
    const { listings = [], ...place } = masterProperty ?? { masterId: "", city: "", locality: null };
    // Several partners can list the same home: the title is the one of the partner who is coming.
    const listing = listings.find((l) => l.agentId === appt.agentId) ?? listings[0];
    return { ...appt, masterProperty: masterProperty && place, propertyTitle: listing?.title ?? null, isDue: appt.scheduledAt.getTime() <= now };
  });
}

export async function getAppointmentsForAgent(agentProfileId: string) {
  return prisma.visitAppointment.findMany({
    where: { agentId: agentProfileId },
    include: { buyer: { select: { name: true, phone: true } }, masterProperty: { select: { masterId: true, city: true, locality: true } } },
    orderBy: { scheduledAt: "desc" },
  });
}
