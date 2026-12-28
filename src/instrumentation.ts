// Next.js's official startup hook — runs once per server process, in both
// dev and prod, whether launched via `next dev`/`next start` or the custom
// server.js. Used to start every BullMQ worker exactly once: the dispatch-
// cascade batch/timeout queue (§3.5), the appointment-reminder queue (§3.7),
// the daily agent-digest queue (§3.2), and the Prime billing/renewal queue
// (§3.1).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startDispatchWorker } = await import("@/lib/queues/dispatchQueue");
  startDispatchWorker();

  const { startReminderWorker } = await import("@/lib/queues/reminderQueue");
  startReminderWorker();

  const { startDigestWorker, scheduleDailyDigest } = await import("@/lib/queues/digestQueue");
  startDigestWorker();
  await scheduleDailyDigest();

  const { startBillingWorker, scheduleDailyBillingCheck } = await import("@/lib/queues/billingQueue");
  startBillingWorker();
  await scheduleDailyBillingCheck();

  // Once a minute: starts the buzzers held for the morning and moves the running ones along, even if no screen is open.
  // No outside cron or Redis needed (the cron route /api/cron/listing-requests also does it).
  const g = globalThis as { __minuteTimer?: ReturnType<typeof setInterval> };
  if (!g.__minuteTimer) {
    const { advanceOpenInterests } = await import("@/lib/buyerInterest");
    const { advanceListingRequestsThrottled } = await import("@/lib/listingRequest");
    const { advanceDueDispatches } = await import("@/lib/dispatch");
    g.__minuteTimer = setInterval(() => {
      void advanceOpenInterests(false, "TIMER").catch(() => 0);
      void advanceListingRequestsThrottled().catch(() => 0);
      void advanceDueDispatches().catch(() => {});
    }, 60_000);
  }
}
