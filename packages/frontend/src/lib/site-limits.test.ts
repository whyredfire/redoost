import { expect, test } from "bun:test";

import { siteLimits } from "./site-limits";

test("the FAQ distinguishes per-file limits from site limits on custom deployments", () => {
  const answer = siteLimits({
    max_file_size: 512 * 1024,
    max_deployment_size: 8 * 1024 ** 2,
    max_deployment_files: 1200,
  });

  expect(answer).toContain("512 KiB per file");
  expect(answer).toContain("8 MiB per site");
  expect(answer).toContain("1,200 files");
});
