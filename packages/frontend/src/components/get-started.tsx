import { createSignal, Show } from "solid-js";

import { AgentLogos } from "@/components/agent-logos";
import { Check, Copy } from "@/components/icons";
import { InstallPicker, managers } from "@/components/install-picker";
import type { Manager } from "@/components/install-picker";
import { Morph } from "@/components/morph";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useCopy } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { agentPrompt, installCommands } from "@/lib/setup";

type Way = "agents" | "developers";

const tab = "whitespace-nowrap max-sm:px-2.5 max-sm:text-[13px]";

export const GetStarted = (props: { class?: string }) => {
  const [chosen, setChosen] = createSignal<Way>("agents");
  const [manager, setManager] = createSignal<Manager>("npm");
  const { copied, copy } = useCopy();
  const agents = () => chosen() === "agents";

  const text = () =>
    agents() ? agentPrompt(location.origin) : installCommands[manager()];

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
      <TabsPanel
        value={chosen()}
        class="bg-card shadow-raised rounded-xl p-3 sm:p-4"
      >
        <div
          translate="no"
          class="font-mono text-[13px] wrap-anywhere sm:text-sm"
        >
          <span aria-hidden="true" class="text-brand mr-2 select-none">
            {agents() ? "›" : "$"}
          </span>
          {text()}
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Show
            when={agents()}
            fallback={
              <InstallPicker
                options={managers}
                value={manager()}
                onChange={setManager}
              />
            }
          >
            <span class="text-muted-foreground text-xs sm:text-sm">
              Paste into your agent.
            </span>
          </Show>
          <Button
            type="button"
            class={cn(
              "bg-brand hover:bg-brand/85 px-3 text-black",
              agents() && "max-[23rem]:w-full"
            )}
            onClick={() => copy(text())}
          >
            <Morph
              morphed={copied()}
              from={
                <>
                  <Copy />
                  {agents() ? "Copy prompt" : "Copy"}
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
      </TabsPanel>
    </Tabs>
  );
};
