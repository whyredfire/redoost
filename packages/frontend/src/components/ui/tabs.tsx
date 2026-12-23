import type { ComponentProps } from "@solidjs/web";
import * as TabsPrimitive from "@ui-sdk/solid/tabs";
import { omit } from "solid-js";

import { cn } from "@/lib/cn";

const { Tabs, TabsPanel } = TabsPrimitive;

const TabsList = (
  props: ComponentProps<typeof TabsPrimitive.TabsList> & { class?: string }
) => {
  const others = omit(props, "class");

  return (
    <TabsPrimitive.TabsList
      class={cn(
        "bg-muted rounded-control inline-flex items-center gap-1 border p-1",
        props.class
      )}
      {...others}
    />
  );
};

const TabsTab = (
  props: ComponentProps<typeof TabsPrimitive.TabsTab> & { class?: string }
) => {
  const others = omit(props, "class");

  return (
    <TabsPrimitive.TabsTab
      class={cn(
        "text-muted-foreground hover:text-foreground aria-selected:bg-background aria-selected:text-foreground focus-visible:ring-ring/50 ease-detent cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-[3px] aria-selected:shadow-sm pointer-coarse:py-3",
        props.class
      )}
      {...others}
    />
  );
};

export { Tabs, TabsList, TabsPanel, TabsTab };
