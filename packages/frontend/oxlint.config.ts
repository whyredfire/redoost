import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import solid from "ultracite/oxlint/solid";
import tanstack from "ultracite/oxlint/tanstack";

import landmines from "../oxlint.landmines.ts";

export default defineConfig({
  env: core.env,
  extends: [core, solid, tanstack, landmines, antiSlop],
  ignorePatterns: core.ignorePatterns,
  jsPlugins: landmines.jsPlugins,
});
