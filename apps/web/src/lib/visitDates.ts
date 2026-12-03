import { sql } from 'drizzle-orm';
import type { DatePrecision } from '@parkquest/types';
import { visits } from '@/lib/db/schema';

/**
 * A visit date's precision for API responses: 'year' (just a year), 'month'
 * (month and year) or 'day'. Select it next to the date it describes.
 */
export const visitDatePrecision = sql<DatePrecision>`COALESCE(${visits.visited_date_precision}, CASE WHEN ${visits.visited_date_exact} THEN 'day' ELSE 'month' END)`;

/** Checks a request's visited_date_precision: 'year' or nothing. */
export const parseDatePrecision = (v: unknown): 'year' | null => (v === 'year' ? 'year' : null);
