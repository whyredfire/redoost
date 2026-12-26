import { cn } from "@/lib/cn";
import type { installCommands } from "@/lib/setup";

export type Manager = keyof typeof installCommands;

export const managers: Manager[] = ["npm", "bun", "pnpm"];

export const InstallPicker = <T extends Manager | "agent">(props: {
  value: T;
  onChange: (name: T) => void;
  options: T[];
}) => (
  <div class="flex items-center gap-1">
    {props.options.map((name) => (
      <button
        type="button"
        aria-pressed={props.value === name ? "true" : "false"}
        onClick={() => props.onChange(name)}
        class={cn(
          "rounded-md px-2 py-1 font-mono text-xs transition-colors pointer-coarse:py-3",
          props.value === name
            ? "bg-muted text-foreground"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        {name}
      </button>
    ))}
  </div>
);
