import type { JSX } from "@solidjs/web";

import { ease } from "@/components/detent/lib/motion";
import { cn } from "@/lib/cn";
import { animated } from "@/lib/motion";

const Face = (props: {
  shown: boolean;
  class?: string;
  children: JSX.Element;
}) => (
  <span
    ref={animated(
      () =>
        props.shown
          ? { opacity: 1, scale: 1, filter: "blur(0px)" }
          : { opacity: 0, scale: 0.8, filter: "blur(6px)" },
      { duration: 0.35, ease: ease.out }
    )}
    aria-hidden={props.shown ? undefined : "true"}
    class={cn("flex items-center justify-center gap-2", props.class)}
  >
    {props.children}
  </span>
);

export const Morph = (props: {
  morphed: boolean;
  from: JSX.Element;
  to: JSX.Element;
}) => (
  <span class="grid items-center *:col-start-1 *:row-start-1">
    <Face shown={!props.morphed}>{props.from}</Face>
    <Face shown={props.morphed}>{props.to}</Face>
  </span>
);
