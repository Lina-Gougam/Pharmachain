// UTC date helpers. Solidity stores each date as 00:00:00 UTC of the printed date,
// so JavaScript must NEVER use local-time conversions (new Date(y, m, d) changes with the PC time zone).

/** "2028-10-01" (date picker text) -> seconds since 1970 at 00:00:00 UTC. */
export function toUnix(dateString) {
  const [y, m, d] = String(dateString).split("-").map(Number);
  if (!y || !m || !d) throw new Error("Invalid date: " + dateString);
  return Math.floor(Date.UTC(y, m - 1, d) / 1000);
}

/** Seconds -> "01 Oct 2028", always shown in UTC. */
export function formatDate(seconds) {
  return new Date(Number(seconds) * 1000).toLocaleDateString("en-GB", {
    timeZone: "UTC", day: "2-digit", month: "short", year: "numeric",
  });
}

/** Seconds -> "01 Oct 2028, 14:30 UTC" (used for registration time, history, recall time). */
export function formatDateTime(seconds) {
  const d = new Date(Number(seconds) * 1000);
  const date = formatDate(seconds);
  const time = d.toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
  return `${date}, ${time} UTC`;
}

/** Today's date as "YYYY-MM-DD" in UTC (handy default for date pickers). */
export function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}
