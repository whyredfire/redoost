import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";

import {
  CalendarClock,
  Check,
  ChevronDown,
  FolderUp,
  GitPullRequest,
  History,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
} from "@/components/icons";
import type { LucideIcon } from "@/components/icons";
import { LiveDot } from "@/components/live-dot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useReducedMotion } from "@/lib/motion";
import { mobileTour, nextDemo } from "@/lib/tour";

const slug = "brave-otter-1a2b";
const stepTime = 5500;

const after = (ms: number) => ({ "animation-delay": `${ms}ms` });

const Rise = (props: { at: number; class?: string; children: JSX.Element }) => (
  <div
    class={cn("animate-rise motion-reduce:animate-none", props.class)}
    style={after(props.at)}
  >
    {props.children}
  </div>
);

const Swap = (props: { at: number; from: JSX.Element; to: JSX.Element }) => (
  <span class="grid shrink-0 items-center justify-items-end *:col-start-1 *:row-start-1">
    <span class="animate-vanish motion-reduce:hidden" style={after(props.at)}>
      {props.from}
    </span>
    <span
      class="animate-rise motion-reduce:animate-none"
      style={after(props.at)}
    >
      {props.to}
    </span>
  </span>
);

const Pill = (props: { live?: boolean; children: JSX.Element }) => (
  <span
    class={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs whitespace-nowrap",
      props.live ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"
    )}
  >
    <Show when={props.live}>
      <LiveDot />
    </Show>
    {props.children}
  </span>
);

const DemoCard = (props: {
  icon: LucideIcon;
  title: string;
  detail: string;
  pill: JSX.Element;
  children: JSX.Element;
}) => {
  const Icon = props.icon;

  return (
    <div class="bg-card animate-rise w-full max-w-sm space-y-4 rounded-2xl p-4 text-sm shadow-xl motion-reduce:animate-none max-[23rem]:p-3 sm:space-y-5 sm:p-5">
      <div class="flex items-center gap-2 sm:gap-3">
        <span class="bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-lg max-[25rem]:hidden">
          <Icon class="size-4" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="font-medium text-pretty wrap-anywhere">{props.title}</p>
          <p class="text-muted-foreground text-xs wrap-anywhere">
            {props.detail}
          </p>
        </div>
        {props.pill}
      </div>
      {props.children}
    </div>
  );
};

const PublishDemo = () => (
  <DemoCard
    icon={FolderUp}
    title="launch-page/"
    detail="14 files"
    pill={
      <Swap
        at={2000}
        from={<Pill>Uploading</Pill>}
        to={<Pill live>Live</Pill>}
      />
    }
  >
    <div class="bg-muted h-1.5 overflow-hidden rounded-full">
      <div
        class="bg-brand animate-fill h-full origin-left rounded-full motion-reduce:animate-none"
        style={after(500)}
      />
    </div>
    <Rise
      at={2200}
      class="bg-muted flex items-center gap-2 rounded-lg px-3 py-2.5 font-mono text-xs"
    >
      <Check class="text-brand size-3.5 shrink-0" />
      {slug}
    </Rise>
  </DemoCard>
);

const VersionRow = (props: {
  version: number;
  note: string;
  children?: JSX.Element;
}) => (
  <div class="flex min-h-11 items-center gap-2 border-t py-1 sm:gap-3">
    <span class="text-muted-foreground font-mono text-xs">
      v{props.version}
    </span>
    <span class="min-w-0 flex-1 text-pretty">{props.note}</span>
    {props.children}
  </div>
);

const UpdateDemo = () => (
  <DemoCard
    icon={RefreshCw}
    title={slug}
    detail="Same link, new version"
    pill={<Pill live>Live</Pill>}
  >
    <div>
      <Rise at={900}>
        <VersionRow version={3} note="Darker hero">
          <Pill>2 files</Pill>
        </VersionRow>
      </Rise>
      <VersionRow version={2} note="Shorter FAQ" />
      <VersionRow version={1} note="First draft" />
    </div>
  </DemoCard>
);

const RollbackDemo = () => (
  <DemoCard
    icon={History}
    title="Versions"
    detail={slug}
    pill={
      <Swap at={1800} from={<Pill>v3</Pill>} to={<Pill>Back on v2</Pill>} />
    }
  >
    <div>
      <VersionRow version={3} note="Broke the menu">
        <Swap at={1800} from={<Pill live>Live</Pill>} to="" />
      </VersionRow>
      <VersionRow version={2} note="Shorter FAQ">
        <Swap
          at={1800}
          from={<Pill>Roll back</Pill>}
          to={<Pill live>Live</Pill>}
        />
      </VersionRow>
      <VersionRow version={1} note="First draft" />
    </div>
  </DemoCard>
);

const ProtectDemo = () => (
  <DemoCard
    icon={KeyRound}
    title="Board deck"
    detail="Needs a password"
    pill={
      <Swap at={2600} from={<Pill>Locked</Pill>} to={<Pill live>Open</Pill>} />
    }
  >
    <div class="bg-muted space-y-1.5 rounded-lg px-3 py-2.5 font-mono text-xs">
      <p>
        <span class="text-brand">$</span> open {slug}
      </p>
      <p>
        Password:{" "}
        <For each={[..."••••••••••"]}>
          {(dot, index) => (
            <span
              class="animate-rise inline-block motion-reduce:animate-none"
              style={after(900 + index() * 130)}
            >
              {dot}
            </span>
          )}
        </For>
      </p>
    </div>
    <Rise at={2800} class="text-muted-foreground text-xs">
      You're in. It won't ask again for 30 days.
    </Rise>
  </DemoCard>
);

const ExpiryDemo = () => (
  <DemoCard
    icon={CalendarClock}
    title="Client mockup"
    detail="Review link"
    pill={
      <Swap at={2600} from={<Pill live>Live</Pill>} to={<Pill>Offline</Pill>} />
    }
  >
    <div class="grid grid-cols-5 gap-1.5 text-center text-xs">
      <For each={["Mon", "Tue", "Wed", "Thu", "Fri"]}>
        {(day, index) => (
          <Rise
            at={400 + index() * 400}
            class={cn(
              "rounded-lg py-3",
              day === "Fri"
                ? "bg-brand/10 text-brand font-medium"
                : "bg-muted text-muted-foreground"
            )}
          >
            {day}
          </Rise>
        )}
      </For>
    </div>
    <Rise at={2800} class="text-muted-foreground text-xs">
      Files and address are kept. Bring it back any time.
    </Rise>
  </DemoCard>
);

const CiDemo = () => (
  <DemoCard
    icon={GitPullRequest}
    title="Pricing page redesign"
    detail="Pull request #42"
    pill={
      <Swap
        at={1900}
        from={<Pill>Running</Pill>}
        to={<Pill live>Passed</Pill>}
      />
    }
  >
    <div class="space-y-2.5">
      <For each={["bun test", "bun run build", "redoost publish dist"]}>
        {(command, index) => (
          <Rise
            at={500 + index() * 500}
            class="flex items-center gap-2 font-mono text-xs"
          >
            <Check class="text-brand size-3.5 shrink-0" />
            {command}
          </Rise>
        )}
      </For>
    </div>
    <Rise at={2300} class="bg-muted rounded-lg px-3 py-2.5 text-xs">
      Preview ready: <span class="font-mono whitespace-nowrap">{slug}</span>
    </Rise>
  </DemoCard>
);

const glow = (first: number, second: number) =>
  `radial-gradient(circle at 20% 15%, oklch(0.75 0.14 ${first} / 0.45), transparent 55%), radial-gradient(circle at 85% 60%, oklch(0.75 0.14 ${second} / 0.4), transparent 55%)`;

const steps = [
  {
    title: "Publish",
    text: "Drop a folder, or let your agent run one command. It's live in seconds.",
    glow: glow(255, 300),
    demo: PublishDemo,
  },
  {
    title: "Update",
    text: "Send the link once. Every new version lands at the same address.",
    glow: glow(300, 350),
    demo: UpdateDemo,
  },
  {
    title: "Roll back",
    text: "Shipped something broken? Go back to an earlier version in a click.",
    glow: glow(30, 85),
    demo: RollbackDemo,
  },
  {
    title: "Protect",
    text: "Put a password on it, and only people who know it get in. Agents can use it too.",
    glow: glow(200, 260),
    demo: ProtectDemo,
  },
  {
    title: "Expire",
    text: "Pick a date and the site goes offline by itself, or keep it up for good.",
    glow: glow(90, 45),
    demo: ExpiryDemo,
  },
  {
    title: "Automate",
    text: "Give CI a token that can only publish, and get a link on every pull request.",
    glow: glow(155, 220),
    demo: CiDemo,
  },
];

export const FeatureTour = () => {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = createSignal(0);
  const [paused, setPaused] = createSignal(false);
  const [picked, setPicked] = createSignal(false);
  const [ended, setEnded] = createSignal(false);

  const advance = () => setActive((current) => (current + 1) % steps.length);

  const pick = (index: number) => {
    setPicked(true);

    if (index !== active()) {
      setActive(index);
      setPaused(false);
      setEnded(false);
    }
  };

  const finish = () => {
    if (picked()) {
      setEnded(true);
      setPaused(true);
    } else {
      advance();
    }
  };

  const toggle = () => {
    if (!paused()) {
      setPaused(true);

      return;
    }

    setPicked(false);
    setPaused(false);

    if (ended()) {
      setEnded(false);
      advance();
    }
  };

  return (
    <section
      id="features"
      class="grid scroll-mt-16 gap-4 border-t py-14 lg:grid-cols-[2fr_3fr] lg:gap-12"
    >
      <div class="flex min-w-0 flex-col justify-between gap-4 lg:gap-8">
        <div class="space-y-3">
          <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            One link. Every version.
          </h2>
          <p class="text-muted-foreground max-w-md text-balance">
            Update your site, restore an earlier version, or control who can
            open it.
          </p>
        </div>
        <fieldset
          aria-label="Site features"
          class="border-border/70 grid grid-cols-[1fr_1fr_1fr_1.15fr] border-b lg:hidden"
        >
          <For each={mobileTour}>
            {(group) => {
              const selected = () => group.demos.includes(active());

              return (
                <button
                  type="button"
                  aria-pressed={selected() ? "true" : "false"}
                  aria-controls="tour-description"
                  class={cn(
                    "before:bg-border/70 relative min-h-11 cursor-pointer text-[13px] font-medium transition-colors before:absolute before:inset-y-3.5 before:left-0 before:w-px first:before:hidden max-[22rem]:text-xs",
                    selected()
                      ? "text-foreground after:bg-brand after:absolute after:inset-x-1/4 after:-bottom-px after:h-0.5 after:rounded-full"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => pick(nextDemo(group.demos, active()))}
                >
                  {group.title}
                </button>
              );
            }}
          </For>
        </fieldset>
        <ul class="hidden lg:block">
          <For each={steps}>
            {(step, index) => {
              const open = () => active() === index();

              return (
                <li>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open() ? "true" : "false"}
                      aria-controls={`tour-${index()}`}
                      class={cn(
                        "hover:text-foreground flex w-full cursor-pointer items-center justify-between py-3 text-left font-medium transition-colors",
                        !open() && "text-muted-foreground"
                      )}
                      onClick={() => pick(index())}
                    >
                      {step.title}
                      <ChevronDown
                        class={cn(
                          "size-4 shrink-0 motion-safe:transition-transform",
                          open() && "rotate-180"
                        )}
                      />
                    </button>
                  </h3>
                  <div
                    id={`tour-${index()}`}
                    inert={!open()}
                    class={cn(
                      "grid transition-[grid-template-rows,opacity] duration-500 motion-reduce:transition-none",
                      open()
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0"
                    )}
                  >
                    <p class="text-muted-foreground min-h-0 overflow-hidden text-sm">
                      <span class="block min-h-13 max-w-xs pb-3">
                        {step.text}
                      </span>
                    </p>
                  </div>
                </li>
              );
            }}
          </For>
        </ul>
        <p
          id="tour-description"
          class="text-muted-foreground min-h-10 text-sm lg:hidden"
        >
          {steps[active()]?.text}
        </p>
      </div>
      <div class="relative grid grid-cols-[minmax(0,1fr)]">
        <div
          aria-hidden="true"
          class={cn(
            "bg-muted relative grid h-84 grid-cols-[minmax(0,1fr)] place-items-center overflow-hidden rounded-2xl p-4 max-[23rem]:p-2 sm:p-5 lg:h-auto lg:min-h-104",
            paused() && "[&_*]:[animation-play-state:paused]!"
          )}
        >
          <For each={steps}>
            {(step, index) => (
              <div
                class={cn(
                  "absolute inset-0 transition-opacity duration-700",
                  active() !== index() && "opacity-0"
                )}
                style={{ "background-image": step.glow }}
              >
                <Show when={!reduceMotion() && active() === index()}>
                  <div
                    class="bg-brand animate-fill absolute inset-x-0 bottom-0 h-1 origin-left"
                    style={{
                      "animation-duration": `${stepTime}ms`,
                      "animation-timing-function": "linear",
                    }}
                    onAnimationEnd={finish}
                  />
                </Show>
              </div>
            )}
          </For>
          <div class="relative grid w-full grid-cols-[minmax(0,1fr)] place-items-center">
            <For each={steps}>
              {(step, index) => {
                const Demo = step.demo;

                return (
                  <Show when={active() === index()}>
                    <Demo />
                  </Show>
                );
              }}
            </For>
          </div>
        </div>
        <Show when={!reduceMotion()}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="absolute right-2.5 bottom-3 rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/70 hover:text-white active:bg-black/70 lg:right-4 lg:bottom-5"
            aria-label={paused() ? "Play the steps" : "Pause the steps"}
            onClick={toggle}
          >
            <Show when={paused()} fallback={<Pause class="fill-current" />}>
              <Play class="translate-x-px fill-current" />
            </Show>
          </Button>
        </Show>
      </div>
    </section>
  );
};
