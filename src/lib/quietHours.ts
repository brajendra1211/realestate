/** No buzzer starts at night (India time): what comes in then is held and rings in the morning. */
const QUIET_FROM_HOUR = 23;
const QUIET_TO_HOUR = 7;
// Keep the wording in step with the two hours above.
export const QUIET_TEXT = "Partners are not rung between 11 pm and 7 am.";
export const QUIET_HELD_TEXT = `${QUIET_TEXT} We will ring them for you at 7 am.`;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const IST_OFFSET_MS = 5.5 * HOUR_MS;

/** When a buzzer may start: right now, or the coming morning if it is night. */
export function ringAt(now = Date.now()): Date {
  const sinceMidnight = (now + IST_OFFSET_MS) % DAY_MS;
  const midnight = now - sinceMidnight;
  if (sinceMidnight >= QUIET_FROM_HOUR * HOUR_MS) return new Date(midnight + DAY_MS + QUIET_TO_HOUR * HOUR_MS);
  if (sinceMidnight < QUIET_TO_HOUR * HOUR_MS) return new Date(midnight + QUIET_TO_HOUR * HOUR_MS);
  return new Date(now);
}

export const isQuietHours = (now = Date.now()) => ringAt(now).getTime() > now;
