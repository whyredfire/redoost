import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { text } from "node:stream/consumers";

const silent = () =>
  new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    },
  });

/** A password typed unseen at a terminal, or piped in, so it never shows up in shell history. */
export const readPassword = async () => {
  if (!process.stdin.isTTY) {
    const piped = await text(process.stdin);

    return piped.replace(/\r?\n$/u, "");
  }

  const lines = createInterface({
    input: process.stdin,
    output: silent(),
    terminal: true,
  });

  process.stderr.write("Password for visitors: ");
  lines.on("SIGINT", () => process.kill(process.pid, "SIGINT"));

  try {
    return await lines.question("");
  } finally {
    lines.close();
    process.stderr.write("\n");
  }
};
