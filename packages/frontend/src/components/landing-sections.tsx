import { defaultLimits, formatBytes } from "@redoost/shared";
import type { Limits } from "@redoost/shared";
import type { JSX } from "@solidjs/web";
import { For } from "solid-js";

import { ExampleFlight } from "@/components/example-flight";
import type { Example } from "@/components/example-flight";
import { ChevronDown } from "@/components/icons";
import { cn } from "@/lib/cn";

const SectionHeading = (props: { title: string; children?: JSX.Element }) => (
  <div class="space-y-3 pt-14 pb-10">
    <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
      {props.title}
    </h2>
    {props.children && (
      <p class="text-muted-foreground max-w-xl text-balance">
        {props.children}
      </p>
    )}
  </div>
);

const panel =
  "bg-border bg-clip-padding grid gap-px overflow-hidden rounded-2xl border";

const pad = "px-4 sm:px-6";

const benefits = [
  {
    amount: "1",
    unit: "link",
    label: "the same after every update",
  },
  {
    amount: "No",
    unit: "expiry",
    label: "online until you take it down",
  },
  {
    amount: "Agent",
    unit: "ready",
    label: "Claude Code, Codex, and more",
  },
  {
    amount: "Open",
    unit: "source",
    label: "MIT licensed, yours to host",
  },
];

export const Benefits = () => (
  <section
    aria-label="Benefits"
    class={cn(panel, "grid-cols-2 md:grid-cols-4")}
  >
    <For each={benefits}>
      {(benefit) => (
        <div class={cn(pad, "bg-card space-y-2 py-8")}>
          <p class="font-mono text-3xl tracking-tight sm:text-4xl">
            {benefit.amount}
            <span class="text-muted-foreground ml-1.5 text-base sm:text-lg">
              {benefit.unit}
            </span>
          </p>
          <p class="text-muted-foreground text-sm text-balance">
            {benefit.label}
          </p>
        </div>
      )}
    </For>
  </section>
);

const uses: Example[] = [
  {
    title: "Decks and reports in HTML",
    text: "A pitch, a slide deck, a trip plan, or a report your AI wrote as one HTML file. Send it like a PDF, and it looks better.",
    href: "https://sweet-pike-2f3a.redoost.site",
  },
  {
    title: "Little tools that run in the browser",
    text: "A one-page app your AI built, like this dashboard that turns a car's drive log into charts. The file never leaves the browser.",
    href: "https://practical-marten-ed6f.redoost.site",
  },
  {
    title: "Review links that tidy up",
    text: "Send a mockup that goes offline on Friday, so nothing is left lying around once the review is done.",
    href: "https://corking-angler-de9b.redoost.site",
  },
  {
    title: "CI reports you can open",
    text: "Playwright, coverage, or Storybook output as a link on the pull request, with a token that can only publish.",
    href: "https://unbeatable-oryx-4f5a.redoost.site",
  },
  {
    title: "Small things for friends",
    text: "A birthday page, a wedding schedule, or a game jam build. Addresses are words, so you can say one out loud.",
    href: "https://pet-kestrel-caf0.redoost.site",
  },
];

export const UseCases = () => (
  <ExampleFlight
    title="What people send with it"
    text="Anything that ends up as HTML. More and more of it is written by an AI, and it deserves better than a file in a chat or a zip in a CI run."
    examples={uses}
  />
);

const questions = (limits: Limits) => [
  {
    question: "Who can see what I publish?",
    answer:
      "Anyone with the link. Addresses are hard to stumble on but not secret, so don't publish anything private. You can take a site offline or delete it at any time.",
  },
  {
    question: "Can my coding agent publish for me?",
    answer:
      "Yes. Anything that can run a shell command can use the CLI, and the redoost skill teaches Claude Code, Codex, Cursor, Antigravity, and OpenCode to publish, check the page, and update it at the same link.",
  },
  {
    question: "Where are my files stored?",
    answer:
      "In S3-compatible storage. Your browser uploads each file directly with its own signed, checksummed request, so the API never handles file contents.",
  },
  {
    question: "How big can a site be?",
    answer: `Files can be up to ${formatBytes(limits.max_file_size)}, and a site up to ${formatBytes(limits.max_deployment_size)} and ${limits.max_deployment_files.toLocaleString("en")} files. Text files are gzipped in your browser first, and the limits are checked as soon as you pick the files.`,
  },
  {
    question: "How long do sites stay online?",
    answer:
      "Until you take them offline or delete them, unless you give them an expiry date. Updates keep the same address, and you can go back to an earlier version.",
  },
  {
    question: "Do I need a build step or any config?",
    answer:
      "No. Upload what you'd serve, like an index.html and its files. redoost doesn't build anything. Single-page apps work too: unknown paths serve index.html, unless you add a 404.html.",
  },
  {
    question: "Can I run my own redoost?",
    answer:
      "Yes. It's open source under the MIT license, with container images and a Helm chart.",
  },
];

export const Faq = (props: { limits: Limits | null }) => (
  <section class="pb-16">
    <SectionHeading title="Frequently Asked Questions" />
    <div class={panel}>
      <For each={questions(props.limits ?? defaultLimits)}>
        {(item) => (
          <details class="bg-card hover:bg-muted group transition-colors duration-200">
            <summary
              class={cn(
                pad,
                "flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium -outline-offset-2 [&::-webkit-details-marker]:hidden"
              )}
            >
              {item.question}
              <ChevronDown class="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p class={cn(pad, "text-muted-foreground max-w-3xl pb-5 text-sm")}>
              {item.answer}
            </p>
          </details>
        )}
      </For>
    </div>
  </section>
);
