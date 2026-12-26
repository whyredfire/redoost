export const agentPrompt = (origin: string) =>
  `Set up redoost using the instructions at ${origin}/agent-setup.md`;

export const installCommands = {
  npm: "npm i -g redoost",
  bun: "bun add -g redoost",
  pnpm: "pnpm add -g redoost",
};
