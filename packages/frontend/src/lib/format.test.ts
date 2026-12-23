import { expect, test } from "bun:test";

import { formatDate, formatExpiry, formatTime } from "./format";

const at = (hours: number, minutes: number) =>
  new Date(2027, 0, 8, hours, minutes).toISOString();

test("midnight counts as the end of the day before", () => {
  const lastDay = formatDate(new Date(2027, 0, 7).toISOString());

  expect(formatExpiry(at(0, 0))).toBe(`online through ${lastDay}`);
});

test("any other time is shown as it is", () => {
  const end = at(18, 30);

  expect(formatExpiry(end)).toBe(
    `goes offline ${formatDate(end)} at ${formatTime(end)}`
  );
});
