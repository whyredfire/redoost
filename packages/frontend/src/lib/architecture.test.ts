import { expect, test } from "bun:test";

import { draw, lit, rows, stages } from "./architecture";

test("draws every stage without broken coordinates", () => {
  for (const pose of Object.values(stages)) {
    for (const publish of [0, 0.4, 1]) {
      expect(draw(pose, { publish, open: 1 - publish })).not.toMatch(
        /NaN|undefined|Infinity/u
      );
    }
  }
});

test("only lights up blocks that exist", () => {
  const names = rows.flatMap((row) => row.nodes.map(([, name]) => name));

  expect(names).toEqual(
    expect.arrayContaining(Object.keys({ ...lit.publish, ...lit.open }))
  );
});
