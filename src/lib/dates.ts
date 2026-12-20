/**
 * Layer: Core helper — clinic date/time utilities
 * Purpose: Formats and compares dates in the clinic's single timezone (Africa/Dar_es_Salaam), where appointments are stored as wall-clock strings ("YYYY-MM-DDTHH:mm").
 * Rules: pure/universal helpers; client-safe (imported by the booking wizard); no SQL, no React, no server-only APIs.
 * Used by: booking wizard, validation, repositories, server actions, notifications and admin pages.
 */

// Date helpers. The clinic operates in one timezone (Africa/Dar_es_Salaam),
// so appointments are stored as wall-clock clinic time strings ("YYYY-MM-DDTHH:mm")
// and all "today"/"now" calculations are done in that timezone.

import { BOOKING_WINDOW_DAYS, CLINIC_TIME_ZONE } from "./constants";

// --- Clinic clock ---

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Today's date in clinic local time as "YYYY-MM-DD". */
export function clinicToday(): string {
  return dayFormatter.format(new Date());
}

/** Current time in clinic local time as "HH:mm" (24-hour clock). */
export function clinicNowTime(): string {
  return timeFormatter.format(new Date());
}

// --- Calendar arithmetic & booking window ---

/** Adds (or subtracts) days to a "YYYY-MM-DD" date string using pure UTC math. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Returns the day of week for a "YYYY-MM-DD" date (0 = Sunday … 6 = Saturday). */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The clinic is closed on Sundays. */
export function isClinicClosed(date: string): boolean {
  return weekdayOf(date) === 0;
}

/**
 * Lists bookable dates within the booking window starting from `fromDate`
 * (default today in clinic time), excluding Sundays.
 */
export function bookableDates(fromDate: string = clinicToday()): string[] {
  const dates: string[] = [];
  for (let i = 0; i < BOOKING_WINDOW_DAYS; i++) {
    const d = addDays(fromDate, i);
    if (!isClinicClosed(d)) dates.push(d);
  }
  return dates;
}

/** Validates the "YYYY-MM-DD" shape and that the date falls inside the bookable window. */
export function isValidBookableDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return bookableDates().includes(date);
}

// --- Slot checks ---

/** Composes the canonical slot key "YYYY-MM-DDTHH:mm" from date and time parts. */
export function slotKey(date: string, time: string): string {
  return `${date}T${time}`;
}

/**
 * A slot is in the past if its date is before today, or it is today and the
 * start time has already passed (or equals now) in clinic local time.
 */
export function isSlotInPast(date: string, time: string): boolean {
  const today = clinicToday();
  if (date !== today) return date < today;
  return time <= clinicNowTime();
}

// --- Timestamps & display formatting ---

/**
 * UTC timestamp in SQLite's default format ("YYYY-MM-DD HH:MM:SS"). Used as a
 * bound parameter so the same SQL runs on SQLite and Postgres.
 */
export function utcNow(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

/**
 * Formats a SQLite UTC timestamp ("YYYY-MM-DD HH:MM:SS", from datetime('now'))
 * as clinic local time, for display in the admin panel. Empty values render
 * as an em dash.
 */
export function formatClinicTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const iso = `${value.replace(" ", "T")}Z`;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TIME_ZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Formats a "YYYY-MM-DD" date as a long Swahili date (e.g. for SMS templates). */
export function formatDateLong(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return new Intl.DateTimeFormat("sw", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/** Pre-formatted parts of a date for rendering compact date chips in the UI. */
export type DateChip = { date: string; weekday: string; day: string; month: string; isToday: boolean };

/** Builds Swahili weekday/day/month labels for a date plus an `isToday` flag in clinic time. */
export function dateChip(date: string): DateChip {
  const d = new Date(`${date}T00:00:00Z`);
  return {
    date,
    weekday: new Intl.DateTimeFormat("sw", { weekday: "short", timeZone: "UTC" }).format(d),
    day: new Intl.DateTimeFormat("sw", { day: "2-digit", timeZone: "UTC" }).format(d),
    month: new Intl.DateTimeFormat("sw", { month: "short", timeZone: "UTC" }).format(d),
    isToday: date === clinicToday(),
  };
}
