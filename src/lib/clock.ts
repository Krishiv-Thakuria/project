/**
 * The application clock. Domain logic reads time from here, and passes it to
 * SQL as a bound parameter rather than calling `now()` in the database, so
 * lease expiry, ranking and seeding are deterministic under test.
 */

let override: (() => Date) | null = null;

export function now(): Date {
  return override ? override() : new Date();
}

/** Freeze or advance time. Tests and the deterministic seed only. */
export function setClock(source: Date | (() => Date) | null): void {
  if (source === null) {
    override = null;
  } else if (source instanceof Date) {
    const fixed = source.getTime();
    override = () => new Date(fixed);
  } else {
    override = source;
  }
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

export function addMinutes(date: Date, minutes: number): Date {
  return addSeconds(date, minutes * 60);
}

export function addHours(date: Date, hours: number): Date {
  return addSeconds(date, hours * 3600);
}

export function addDays(date: Date, days: number): Date {
  return addSeconds(date, days * 86400);
}
