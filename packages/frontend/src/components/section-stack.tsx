import { scroll } from "motion";
import { For, onSettled } from "solid-js";

import { AgentDemo } from "@/components/agent-demo";
import { Architecture } from "@/components/architecture";
import { FeatureTour } from "@/components/feature-tour";
import { UseCases } from "@/components/landing-sections";
import { TerminalSection } from "@/components/terminal-section";
import { cn } from "@/lib/cn";
import { inset, sheet, stageQuery } from "@/lib/layout";
import { useReducedMotion } from "@/lib/motion";
import { justTabbed } from "@/lib/tabbed";

const pinned = cn(
  sheet,
  inset,
  "stage:sticky stage:top-18 stage:min-h-144 grid grid-cols-[minmax(0,1fr)] content-center *:border-t-0 max-md:*:py-8"
);

const overlap = "mt-4 stage:-mt-10";
const overlapSize = 40;
const headerHeight = 56;
const pinnedTop = 72;
const cornerRadius = 24;
const roundingDistance = 280;

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));

  return t * t * (3 - 2 * t);
};

const roundArriving = (cards: HTMLElement[], stage: boolean) => {
  const tops = cards.map((card) => card.getBoundingClientRect().top);

  for (const [index, card] of cards.entries()) {
    const distance = index === 0 ? 0 : (tops[index] ?? 0) - pinnedTop;

    card.style.borderRadius = stage
      ? `${cornerRadius * smooth(1 - distance / roundingDistance)}px`
      : "";
  }
};

const blurCovered = (layers: Element[]) => {
  const boxes = layers.map((layer) => layer.getBoundingClientRect());

  for (const [index, layer] of layers.entries()) {
    const box = boxes[index];
    const next = boxes[index + 1];

    if (!box || !next) {
      return;
    }

    const covered =
      (box.bottom - next.top - overlapSize) /
      (box.bottom - Math.max(box.top, pinnedTop) - overlapSize);

    const fade = Math.min(1, Math.max(0, (covered - 0.5) * 2));

    for (const part of layer.children) {
      if (part instanceof HTMLElement) {
        part.style.filter = fade > 0 && fade < 1 ? `blur(${fade * 14}px)` : "";
        part.style.opacity = fade > 0 ? String(1 - fade) : "";
      }
    }
  }
};

export const uncover = (event: FocusEvent & { currentTarget: HTMLElement }) => {
  const marker = event.currentTarget.previousElementSibling;

  if (
    marker &&
    matchMedia(stageQuery).matches &&
    justTabbed() &&
    marker.getBoundingClientRect().top < 0
  ) {
    marker.scrollIntoView();
  }
};

const sections = [
  { Section: AgentDemo, gap: "", class: cn(pinned, "stage:pb-10") },
  { Section: TerminalSection, gap: overlap, class: cn(pinned, "stage:pb-10") },
  { Section: UseCases, gap: overlap, class: "" },
  {
    Section: FeatureTour,
    gap: "mt-4 stage:-mt-[100svh]",
    class: cn(pinned, "stage:pb-10"),
  },
  { Section: Architecture, gap: overlap, class: pinned },
];

export const SectionStack = (props: { top: HTMLElement }) => {
  let stack!: HTMLDivElement;
  const reduceMotion = useReducedMotion();

  onSettled(() => {
    if (reduceMotion() || matchMedia("(pointer: coarse)").matches) {
      return;
    }

    const { top } = props;

    const pinTop = new ResizeObserver(() => {
      top.style.top = `${Math.min(headerHeight, innerHeight - top.offsetHeight)}px`;
    });

    pinTop.observe(top);

    const cards = [...stack.querySelectorAll<HTMLElement>("[data-sheet]")];
    const stage = matchMedia(stageQuery);

    const stopScroll = scroll(() => {
      roundArriving(cards, stage.matches);
      blurCovered([top, ...cards]);
    });

    return () => {
      pinTop.disconnect();
      stopScroll();
    };
  });

  return (
    <div ref={stack}>
      <For each={sections}>
        {({ Section, gap, class: name }) => (
          <>
            <div class={cn("scroll-mt-18", gap)} />
            <div
              class={name}
              data-sheet={Section === UseCases ? undefined : ""}
              onFocusIn={Section === UseCases ? undefined : uncover}
            >
              <Section />
            </div>
          </>
        )}
      </For>
    </div>
  );
};
