import { createEffect, createSignal, For, onSettled } from "solid-js";

import claude from "@/assets/agents/claude.svg";
import { Check } from "@/components/icons";
import { LiveDot } from "@/components/live-dot";
import { cn } from "@/lib/cn";
import { sitesOriginUrl as origin } from "@/lib/config";
import { useReducedMotion } from "@/lib/motion";

type Kind = "you" | "agent" | "command" | "done" | "link";

const slug = "brave-otter-1a2b";

const address = () =>
  origin() ? `${origin()?.protocol}//${slug}.${origin()?.host}` : slug;

const lines = () => {
  const script: [Kind, string][] = [
    ["you", "Build a pricing page for the launch and send me a link."],
    ["agent", "Built it in dist/. Publishing…"],
    ["command", 'redoost publish dist --description "Pricing draft"'],
    ["done", "14 files · 212 KiB · live"],
    ["link", address()],
    ["agent", "Opened it to check: it loads. Here's the link."],
    ["you", "Make the hero darker and cut the FAQ in half."],
    ["command", `redoost publish dist --update ${slug}`],
    ["done", "2 files changed · version 2 · same link"],
  ];

  return script;
};

const Line = (props: { kind: Kind; text: string }) => {
  switch (props.kind) {
    case "you": {
      return (
        <p>
          <span class="text-muted-foreground select-none">you › </span>
          {props.text}
        </p>
      );
    }

    case "agent": {
      return (
        <p>
          <span class="text-brand select-none">agent › </span>
          <span class="text-muted-foreground">{props.text}</span>
        </p>
      );
    }

    case "command": {
      return (
        <p class="text-muted-foreground">
          <span class="text-brand select-none">$ </span>
          {props.text}
        </p>
      );
    }

    case "done": {
      return (
        <p class="text-muted-foreground flex items-center gap-1.5">
          <Check class="text-brand size-3.5 shrink-0" />
          {props.text}
        </p>
      );
    }

    default: {
      return (
        <p class="decoration-brand truncate underline underline-offset-4">
          {props.text}
        </p>
      );
    }
  }
};

export const AgentDemo = () => {
  let card!: HTMLDivElement;
  const reduceMotion = useReducedMotion();
  const [seen, setSeen] = createSignal(false);
  const [shown, setShown] = createSignal(0);
  const count = lines().length;

  onSettled(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(card);

    return () => observer.disconnect();
  });

  createEffect(
    () => (seen() && !reduceMotion() ? shown() : count),
    (current) => {
      if (current >= count) {
        return;
      }

      const asked = lines()[current - 1]?.[0] === "you";

      const timer = setTimeout(() => setShown(current + 1), asked ? 1400 : 750);

      return () => clearTimeout(timer);
    }
  );

  return (
    <section class="grid items-center gap-8 border-t py-14 md:grid-cols-2 md:gap-12">
      <div class="space-y-3">
        <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          Ask for a link. Get one.
        </h2>
        <p class="text-muted-foreground max-w-md text-balance">
          Your agent builds the page, publishes it, checks it loads, and hands
          you the link. Ask for changes, and the next version lands at the same
          address.
        </p>
      </div>
      <p class="sr-only">
        A coding agent builds a pricing page, publishes it with redoost, then
        updates it at the same link.
      </p>
      <div
        ref={card}
        aria-hidden="true"
        class="bg-card shadow-raised min-w-0 overflow-hidden rounded-xl"
      >
        <div class="text-muted-foreground flex items-center gap-2 border-b px-4 py-2.5 text-xs">
          <img src={claude} alt="" class="size-3.5" />
          Claude Code
          <span class="ml-auto flex items-center gap-1.5 font-mono">
            <LiveDot pulse />
            {slug}
          </span>
        </div>
        <div class="space-y-1.5 px-4 py-4 font-mono text-xs sm:text-sm">
          <For each={lines()}>
            {(line, index) => (
              <div
                class={cn(
                  "transition-opacity duration-300",
                  !reduceMotion() && index() >= shown() && "opacity-0"
                )}
              >
                <Line kind={line[0]} text={line[1]} />
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  );
};
