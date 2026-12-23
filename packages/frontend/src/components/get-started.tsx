import { createEffect, createSignal, For } from "solid-js";

import { AgentLogos } from "@/components/agent-logos";
import { ease } from "@/components/detent/lib/motion";
import { Check, Copy } from "@/components/icons";
import { Morph } from "@/components/morph";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useCopy } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { animated, useReducedMotion } from "@/lib/motion";

type Way = "agents" | "developers";

const prompt = `Fetch and follow the instructions to set me up for redoost from ${location.origin}/agent-setup.md`;

const managers = ["npm", "bun", "pnpm"];
const managerTime = 2400;

const focus = (shown: () => boolean) =>
  animated(
    () =>
      shown()
        ? { opacity: 1, filter: "blur(0px)" }
        : { opacity: 0, filter: "blur(8px)" },
    { duration: 0.5, ease: ease.out }
  );

const line =
  "overflow-x-auto overscroll-x-contain rounded-sm py-1.5 pr-6 whitespace-nowrap [mask-image:linear-gradient(to_left,transparent,black_1.5rem)] [scrollbar-width:none]";

const Sign = (props: { children: string }) => (
  <span class="text-brand mr-2.5 select-none">{props.children}</span>
);

const tab = "whitespace-nowrap max-sm:px-2.5 max-sm:text-[13px]";

export const GetStarted = (props: { class?: string }) => {
  const reduceMotion = useReducedMotion();
  const [chosen, setChosen] = createSignal<Way>("agents");
  const [turn, setTurn] = createSignal(0);
  const [held, setHeld] = createSignal(false);
  const { copied, copy } = useCopy();

  const manager = () => managers[turn()] ?? "npm";

  const text = () =>
    chosen() === "agents" ? prompt : `${manager()} add -g redoost`;

  createEffect(
    () =>
      chosen() === "agents" || held() || copied() || reduceMotion()
        ? null
        : turn(),
    (current) => {
      if (current === null) {
        return;
      }

      const timer = setTimeout(
        () => setTurn((current + 1) % managers.length),
        managerTime
      );

      return () => clearTimeout(timer);
    }
  );

  return (
    <Tabs
      value={chosen()}
      onValueChange={(value: Way | null) => value && setChosen(value)}
      class={cn("w-full max-w-xl text-left", props.class)}
    >
      <TabsList aria-label="Get started" class="mb-3">
        <TabsTab value="agents" class={cn(tab, "flex items-center gap-2")}>
          For agents
          <AgentLogos class="max-[22rem]:hidden" />
        </TabsTab>
        <TabsTab value="developers" class={tab}>
          For developers
        </TabsTab>
      </TabsList>
      <div
        translate="no"
        class="bg-card shadow-raised flex items-center gap-3 rounded-xl p-2 pl-4"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocusIn={() => setHeld(true)}
        onFocusOut={() => setHeld(false)}
      >
        <TabsPanel
          value={chosen()}
          class="grid min-w-0 flex-1 font-mono text-[13px] *:col-start-1 *:row-start-1 sm:text-sm"
        >
          <p
            ref={focus(() => chosen() === "agents")}
            inert={chosen() !== "agents"}
            class={line}
          >
            <Sign>›</Sign>
            {prompt}
          </p>
          <p
            ref={focus(() => chosen() === "developers")}
            inert={chosen() !== "developers"}
            class={line}
          >
            <Sign>$</Sign>
            <span
              class="inline-grid transition-[width] duration-500 *:col-start-1 *:row-start-1 motion-reduce:transition-none"
              style={{ width: `${manager().length}ch` }}
            >
              <For each={managers}>
                {(name) => (
                  <span
                    ref={focus(() => manager() === name)}
                    aria-hidden={manager() === name ? undefined : "true"}
                  >
                    {name}
                  </span>
                )}
              </For>
            </span>{" "}
            add -g redoost
          </p>
        </TabsPanel>
        <Button
          type="button"
          class="bg-brand hover:bg-brand/85 px-3 text-black"
          onClick={() => copy(text())}
        >
          <Morph
            morphed={copied()}
            from={
              <>
                <Copy />
                Copy
              </>
            }
            to={
              <>
                <Check />
                Copied
              </>
            }
          />
        </Button>
      </div>
    </Tabs>
  );
};
