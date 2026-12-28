import { countriesPerDay } from "./perDay";

const day = (d: number, countries?: Record<string, number>, unknownCountry?: number) => ({ day: `2026-12-0${d}`, online: 0, offline: 0, countries, unknownCountry });

describe("where players are from, per day", () => {
  it("has a row for each country, most battles first, with a number for every day", () => {
    expect(countriesPerDay([day(1, { NL: 1, DE: 2 }, 0), day(2, {}, 3), day(3, { NL: 4, BE: 2 }, 0)])).toEqual({
      countries: [
        { country: "NL", total: 5, days: [1, 0, 4] },
        { country: "BE", total: 2, days: [0, 0, 2] },
        { country: "DE", total: 2, days: [2, 0, 0] },
      ],
      unknown: [0, 3, 0],
    });
  });

  it("is not there from a server that does not know it yet", () => {
    expect(countriesPerDay([day(1), day(2)])).toBeNull();
  });
});
