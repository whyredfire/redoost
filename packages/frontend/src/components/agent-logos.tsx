import { For } from "solid-js";

import antigravity from "@/assets/agents/antigravity.svg";
import claude from "@/assets/agents/claude.svg";
import codex from "@/assets/agents/codex.png";
import cursor from "@/assets/agents/cursor.svg";
import { cn } from "@/lib/cn";

const agents: { name: string; logo: string }[] = [
  { name: "Claude", logo: claude },
  { name: "Codex", logo: codex },
  { name: "Cursor", logo: cursor },
  { name: "Antigravity", logo: antigravity },
];

export const AgentLogos = (props: { class?: string }) => (
  <span
    class={cn("flex items-center -space-x-0.5", props.class)}
    aria-hidden="true"
  >
    <For each={agents}>
      {({ name, logo }) => (
        <img src={logo} alt="" title={name} class="size-3.5 object-contain" />
      )}
    </For>
  </span>
);
