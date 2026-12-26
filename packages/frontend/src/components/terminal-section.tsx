import { createSignal, For, Show } from "solid-js";

import { CopyButton } from "@/components/copy-button";
import { ease } from "@/components/detent/lib/motion";
import { InstallPicker, managers } from "@/components/install-picker";
import { sitesOriginUrl as origin } from "@/lib/config";
import { animated } from "@/lib/motion";
import { installCommands } from "@/lib/setup";

const tabs = {
  agent: ["npx skills add whyredfire/redoost", "redoost login"],
  npm: [installCommands.npm, "redoost login", "redoost publish ./dist"],
  bun: [installCommands.bun, "redoost login", "redoost publish ./dist"],
  pnpm: [installCommands.pnpm, "redoost login", "redoost publish ./dist"],
};

type Manager = keyof typeof tabs;

const options: Manager[] = ["agent", ...managers];

const Prompt = () => <span class="text-brand select-none">$ </span>;

export const TerminalSection = () => {
  const [manager, setManager] = createSignal<Manager>("agent");

  const commands = () => tabs[manager()];

  return (
    <section class="grid items-center gap-8 border-t py-14 md:grid-cols-2 md:gap-12">
      <div class="space-y-3">
        <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          Start from your terminal.
        </h2>
        <p class="text-muted-foreground max-w-md text-balance">
          Add the redoost skill to your agent or install the CLI for scripts and
          CI. The CLI requires Node.js 20 or later.
        </p>
      </div>
      <div
        translate="no"
        class="bg-card shadow-raised min-w-0 overflow-hidden rounded-xl"
      >
        <div class="flex items-center gap-0 border-b p-1.5">
          <InstallPicker
            options={options}
            value={manager()}
            onChange={setManager}
          />
          <div class="ml-auto">
            <CopyButton
              text={commands().join("\n")}
              label="Copy the commands"
              hint="Copy commands"
              size="icon-xs"
            />
          </div>
        </div>
        <div class="grid px-4 py-4 font-mono text-sm wrap-anywhere *:col-start-1 *:row-start-1">
          <For each={options}>
            {(name) => (
              <div
                ref={animated(
                  () =>
                    manager() === name
                      ? { opacity: 1, filter: "blur(0px)" }
                      : { opacity: 0, filter: "blur(8px)" },
                  { duration: 0.4, ease: ease.out }
                )}
                inert={manager() !== name}
                class="space-y-1.5"
              >
                <For each={tabs[name]}>
                  {(command) => (
                    <p>
                      <Prompt />
                      {command}
                    </p>
                  )}
                </For>
                <Show when={name === "agent"}>
                  <p>
                    <span class="text-muted-foreground select-none">
                      you ›{" "}
                    </span>
                    Publish this and send me the link.
                  </p>
                </Show>
                <p class="text-muted-foreground">
                  Published{" "}
                  <span class="hidden sm:inline">
                    {origin() ? `${origin()?.protocol}//` : ""}
                  </span>
                  <span class="text-foreground">brave-otter-1a2b</span>
                  {origin() ? `.${origin()?.host}` : ""}
                </p>
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  );
};
