export function getKolkataDate(date = new Date()) {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) throw new TypeError("Invalid date");

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const m = Object.fromEntries(
    parts.filter((p) => p.type !== "literal").map((p) => [p.type, p.value])
  );
  return `${m.year}-${m.month}-${m.day}`;
}

function parseBusinessDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError("Business date must use YYYY-MM-DD");
  }

  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year
    || utc.getUTCMonth() !== month - 1
    || utc.getUTCDate() !== day
  ) {
    throw new TypeError("Invalid business date");
  }
  return { year, month, day };
}

function formatBusinessDate({ year, month, day }) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addUtcDays(parts, days) {
  const value = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: value.getUTCFullYear(),
    month: value.getUTCMonth() + 1,
    day: value.getUTCDate(),
  };
}

function toKolkataUtcBoundary(parts) {
  return new Date(`${formatBusinessDate(parts)}T00:00:00.000+05:30`);
}

function businessDateFromInput(value) {
  return typeof value === "string" ? value : getKolkataDate(value);
}

export function getKolkataDayRange(date = new Date()) {
  const parts = parseBusinessDate(businessDateFromInput(date));
  const start = toKolkataUtcBoundary(parts);
  const end = toKolkataUtcBoundary(addUtcDays(parts, 1));
  return { start, end };
}

export function getKolkataMonthRange(date = new Date()) {
  const current = parseBusinessDate(businessDateFromInput(date));
  const startParts = { year: current.year, month: current.month, day: 1 };
  const endParts = current.month === 12
    ? { year: current.year + 1, month: 1, day: 1 }
    : { year: current.year, month: current.month + 1, day: 1 };
  const start = toKolkataUtcBoundary(startParts);
  const end = toKolkataUtcBoundary(endParts);
  return { start, end };
}

export function getKolkataDateRange(startDate, endDate = startDate) {
  const startParts = parseBusinessDate(startDate);
  const endParts = parseBusinessDate(endDate);
  const start = toKolkataUtcBoundary(startParts);
  const end = toKolkataUtcBoundary(addUtcDays(endParts, 1));

  if (end <= start) throw new RangeError("End date must not precede start date");
  return { start, end };
}
