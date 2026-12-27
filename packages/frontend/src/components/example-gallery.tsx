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
    <section
      id="examples"
      class="grid scroll-mt-16 items-center gap-4 py-14 md:grid-cols-[2fr_3fr] md:gap-12"
    >
      <div class="space-y-3">
        <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {props.title}
        </h2>
        <p class="text-muted-foreground max-w-md text-balance">{props.text}</p>
      </div>
      <div class="min-w-0">
        <ul
          ref={list}
          aria-label="Example sites"
          onScroll={() =>
            setCurrent(Math.round(list.scrollLeft / list.clientWidth))
          }
          class="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth"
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
        <div class="flex justify-end gap-3 px-1 pt-3">
          <Button
            variant="outline"
            size="icon"
            class="rounded-full"
            aria-label="Previous example"
            disabled={current() === 0}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <span class="sr-only" aria-live="polite">
            Example {current() + 1} of {props.examples.length}
          </span>
          <Button
            variant="outline"
            size="icon"
            class="rounded-full"
            aria-label="Next example"
            disabled={current() === props.examples.length - 1}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </section>
  );
};
