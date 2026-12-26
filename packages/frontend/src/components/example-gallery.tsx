import { createSignal, For } from "solid-js";

import { ChevronLeft, ChevronRight, ExternalLink } from "@/components/icons";
import { SitePreview } from "@/components/site-preview";
import { Button } from "@/components/ui/button";

export interface Example {
  title: string;
  text: string;
  href: string;
}

export const ExampleGallery = (props: {
  title: string;
  text: string;
  examples: Example[];
}) => {
  let list!: HTMLUListElement;
  const [current, setCurrent] = createSignal(0);

  const move = (direction: number) => {
    list.scrollBy({ left: direction * list.clientWidth });
  };

  return (
    <section class="grid items-center gap-6 py-14 md:grid-cols-[2fr_3fr] md:gap-12">
      <div class="space-y-3">
        <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {props.title}
        </h2>
        <p class="text-muted-foreground max-w-md text-balance">{props.text}</p>
        <div class="flex items-center gap-3 pt-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous example"
            disabled={current() === 0}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <span
            class="text-muted-foreground font-mono text-sm"
            aria-live="polite"
          >
            {current() + 1} / {props.examples.length}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next example"
            disabled={current() === props.examples.length - 1}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <ul
        ref={list}
        aria-label="Example sites"
        onScroll={() =>
          setCurrent(Math.round(list.scrollLeft / list.clientWidth))
        }
        class="flex min-w-0 snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth"
      >
        <For each={props.examples}>
          {(example) => (
            <li class="w-full shrink-0 snap-start p-1">
              <SitePreview url={example.href} bare />
              <a
                href={example.href}
                target="_blank"
                rel="noreferrer"
                class="hover:text-brand mt-3 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline pointer-coarse:mt-0 pointer-coarse:py-3"
              >
                {example.title}
                <ExternalLink class="size-3.5" />
              </a>
              <p class="text-muted-foreground mt-1 text-sm text-pretty">
                {example.text}
              </p>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
};
