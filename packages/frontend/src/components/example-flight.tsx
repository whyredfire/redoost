import { scroll } from "motion";
import { For, onSettled } from "solid-js";

import { ExternalLink } from "@/components/icons";
import { SitePreview } from "@/components/site-preview";
import { cn } from "@/lib/cn";
import { flightAt, place, progressFor } from "@/lib/flight";
import { inset, sheet, stageQuery } from "@/lib/layout";
import { justTabbed } from "@/lib/tabbed";

export interface Example {
  title: string;
  text: string;
  href: string;
}

const coverScreens = 1;
const flightScreens = 1.75;
const flightShare = flightScreens / (flightScreens + coverScreens);

export const ExampleFlight = (props: {
  title: string;
  text: string;
  examples: Example[];
}) => {
  let runway!: HTMLElement;
  let screen!: HTMLDivElement;
  let space!: HTMLUListElement;

  const stage = matchMedia(stageQuery);

  const cards = () =>
    [...space.children].filter((card) => card instanceof HTMLElement);

  const fly = (progress: number) => {
    screen.style.opacity = progress < 1 ? "1" : "0";
    const list = cards();
    const at = flightAt(Math.min(1, progress / flightShare), list.length);

    for (const [index, card] of list.entries()) {
      const { x, y, scale, turn, tilt, blur, opacity, order } = place(
        index,
        at,
        {
          width: space.clientWidth,
          height: space.clientHeight,
          card: card.offsetWidth,
        }
      );

      card.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale}) perspective(1200px) rotateY(${turn}deg) rotateZ(${tilt}deg)`;
      card.style.filter = blur > 0 ? `blur(${blur}px)` : "none";
      card.style.opacity = String(opacity);
      card.style.pointerEvents = opacity > 0 ? "" : "none";
      card.style.zIndex = String(order);
    }
  };

  onSettled(() => {
    let stop: (() => void) | undefined;

    const start = () => {
      stop?.();
      stop = undefined;

      if (stage.matches) {
        stop = scroll(fly, {
          target: runway,
          offset: ["start start", "end end"],
        });

        return;
      }

      for (const card of [screen, ...cards()]) {
        card.removeAttribute("style");
      }
    };

    start();
    stage.addEventListener("change", start);

    return () => {
      stage.removeEventListener("change", start);
      stop?.();
    };
  });

  const reveal = (index: number) => {
    const { top, height } = runway.getBoundingClientRect();
    const length = height - innerHeight;

    scrollTo({
      top:
        scrollY +
        top +
        progressFor(index, props.examples.length) * flightShare * length,
    });
  };

  return (
    <section ref={runway} class="stage:h-[375svh]">
      <div
        ref={screen}
        data-sheet=""
        class={cn(
          sheet,
          "stage:sticky stage:top-18 stage:h-[calc(100svh-4.5rem)] flex flex-col overflow-clip"
        )}
      >
        <div class={cn(inset, "space-y-3 pt-8 pb-5 md:pt-14")}>
          <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            {props.title}
          </h2>
          <p class="text-muted-foreground max-w-xl text-balance">
            {props.text}
          </p>
        </div>
        <ul
          ref={space}
          aria-label="Example sites"
          class="stage:block stage:overflow-visible stage:p-0 relative flex flex-1 snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-4 overflow-x-auto overscroll-x-contain px-4 pt-1 pb-8 sm:scroll-px-8 sm:px-8 lg:px-12"
        >
          <For each={props.examples}>
            {(example, index) => (
              <li
                class="stage:absolute stage:top-1/2 stage:left-1/2 stage:will-change-transform stage:w-[min(82vw,40rem,78svh)] w-[min(78vw,24rem)] shrink-0 snap-start"
                onFocusIn={() => {
                  if (stage.matches && justTabbed()) {
                    reveal(index());
                  }
                }}
              >
                <SitePreview url={example.href} bare />
                <a
                  href={example.href}
                  target="_blank"
                  rel="noreferrer"
                  class="hover:text-brand mt-3 flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline pointer-coarse:mt-0 pointer-coarse:py-3"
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
      </div>
    </section>
  );
};
