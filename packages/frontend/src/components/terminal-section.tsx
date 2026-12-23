import { createSignal, For, Show } from "solid-js";

import { CopyButton } from "@/components/copy-button";
import { ease } from "@/components/detent/lib/motion";
import { cn } from "@/lib/cn";
import { sitesOriginUrl as origin } from "@/lib/config";
import { animated } from "@/lib/motion";

const tabs = {
  agent: ["npx skills add whyredfire/redoost", "redoost login"],
  npm: ["npm i -g redoost", "redoost login", "redoost publish ./dist"],
  bun: ["bun add -g redoost", "redoost login", "redoost publish ./dist"],
};

type Manager = keyof typeof tabs;

const managers: Manager[] = ["agent", "npm", "bun"];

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
          Add the skill and your agent takes it from there, or install the CLI
          for scripts and CI. Either way, you sign in once. The CLI needs
          Node.js 20 or later.
        </p>
      </div>
      <div
        translate="no"
        class="bg-card shadow-raised min-w-0 overflow-hidden rounded-xl"
      >
        <div class="flex items-center gap-1 border-b py-1.5 pr-1.5 pl-2">
          {managers.map((name) => (
            <button
              type="button"
              aria-pressed={manager() === name ? "true" : "false"}
              onClick={() => setManager(name)}
              class={cn(
                "rounded-md px-2 py-1 font-mono text-xs transition-colors pointer-coarse:px-3 pointer-coarse:py-3.5",
                manager() === name
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {name}
            </button>
          ))}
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
          <For each={managers}>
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
