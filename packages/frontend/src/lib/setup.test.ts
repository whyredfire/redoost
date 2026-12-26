import { expect, test } from "bun:test";

import { agentPrompt, installCommands } from "./setup";

test("the setup prompt points to the current installation", () => {
  expect(agentPrompt("https://example.org")).toBe(
    "Set up redoost using the instructions at https://example.org/agent-setup.md"
  );
});

test("each installer has a stable global install command", () => {
  expect(installCommands).toEqual({
    npm: "npm i -g redoost",
    bun: "bun add -g redoost",
    pnpm: "pnpm add -g redoost",
  });
});
