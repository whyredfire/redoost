import { expect, test } from "bun:test";

import { mobileTour, nextDemo } from "./tour";

test("four mobile controls cover all six demos in order", () => {
  expect(mobileTour.map((group) => group.title)).toEqual([
    "Publish",
    "Version",
    "Protect",
    "Automate",
  ]);
  expect(mobileTour.flatMap((group) => group.demos)).toEqual([
    0, 1, 2, 3, 4, 5,
  ]);
});

test("tapping a group again cycles only through its own demos", () => {
  expect(nextDemo([1, 2], 5)).toBe(1);
  expect(nextDemo([1, 2], 1)).toBe(2);
  expect(nextDemo([1, 2], 2)).toBe(1);
  expect(nextDemo([3, 4], 3)).toBe(4);
  expect(nextDemo([5], 5)).toBe(5);
});
