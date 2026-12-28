// Where players are from for each day: the days of the statistics turned into
// rows, a country in each, for the table on the statistics page.
import type { StatsDay } from "../../server/src/stats";

export interface CountryDays {
  /** The country code. */
  country: string;
  total: number;
  /** The battles of each day, in the order of the days. */
  days: number[];
}

/**
 * The countries of these days, most battles first, with how many battles each day had there; and the battles of each
 * day with no known country. Null from a server that does not tell the countries of a day.
 */
export function countriesPerDay(daily: StatsDay[]): { countries: CountryDays[]; unknown: number[] } | null {
  if (!daily.every((d) => d.countries)) return null;
  const codes = [...new Set(daily.flatMap((d) => Object.keys(d.countries!)))];
  const countries = codes.map((country) => {
    const days = daily.map((d) => d.countries![country] ?? 0);
    return { country, total: days.reduce((a, b) => a + b, 0), days };
  });
  return { countries: countries.sort((a, b) => b.total - a.total || a.country.localeCompare(b.country)), unknown: daily.map((d) => d.unknownCountry ?? 0) };
}
