import { expect, test } from "bun:test";

import { flightAt, place, progressFor } from "./flight";

const room = { width: 1200, height: 600, card: 640 };

test("every card comes fully into focus at its own point in the scroll", () => {
  for (const index of [0, 1, 2, 3, 4]) {
    const card = place(index, flightAt(progressFor(index, 5), 5), room);

    expect(card.scale).toBeCloseTo(1);
    expect(card.opacity).toBeCloseTo(1);
    expect(card.blur).toBe(0);
    expect(Math.abs(card.x) + room.card / 2).toBeLessThan(room.width / 2);
  }
});

test("cards behind the camera are gone, and the last one stays", () => {
  expect(place(0, 1, room).opacity).toBe(0);
  expect(place(4, flightAt(1, 5), room).opacity).toBeCloseTo(1);
});
