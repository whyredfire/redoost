import { defaultLimits } from "@redoost/shared";
import type { Limits } from "@redoost/shared";
import type { JSX } from "@solidjs/web";
import { For } from "solid-js";

import { ExampleGallery } from "@/components/example-gallery";
import type { Example } from "@/components/example-gallery";
import { ChevronDown } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { repository } from "@/lib/config";
import { siteLimits } from "@/lib/site-limits";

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
    amount: "One",
    unit: "link",
    label: "Every update, same address.",
  },
  {
    amount: "No",
    unit: "expiry",
    label: "Unless you choose one.",
  },
  {
    amount: "Agent",
    unit: "ready",
    label: "Claude Code, Codex, and more.",
  },
  {
    amount: "Open",
    unit: "source",
    label: "MIT licensed. Self-hostable.",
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
    title: "Slide decks",
    text: "Share an interactive presentation with a link. No attachments or downloads.",
    href: "https://paramount-nuthatch-0a20.redoost.site",
  },
  {
    title: "Interactive tools",
    text: "Turn a small browser app into something anyone can use.",
    href: "https://close-lapwing-9b05.redoost.site",
  },
  {
    title: "Design previews",
    text: "Send a mockup for review. Set it to expire when you're done.",
    href: "https://welcome-tuna-7c0d.redoost.site",
  },
  {
    title: "CI reports",
    text: "Publish test results and coverage reports directly from your pipeline.",
    href: "https://sturdy-toucan-d2a2.redoost.site",
  },
  {
    title: "Personal projects",
    text: "A birthday invitation, a weekend project, or something just for fun.",
    href: "https://tremendous-nighthawk-6e04.redoost.site",
  },
];

export const UseCases = () => (
  <ExampleGallery
    title="See what you can publish."
    text="Choose an example to open the live site."
    examples={uses}
  />
);

const questions = (limits: Limits) => [
  {
    question: "Is redoost free?",
    answer:
      "Yes. The hosted service at redoost.whyredfire.dev includes 500 MiB of free storage per account. Saved versions count toward that limit.",
  },
  {
    question: "Do I need an AI agent?",
    answer:
      "No. Sign in and drop a folder, a zip, or a single HTML file into your browser. You can also publish from the terminal.",
  },
  {
    question: "Who can see what I publish?",
    answer:
      "Anyone with the link can open your site unless you set a password. You can take it offline or delete it at any time.",
  },
  {
    question: "Can my coding agent publish for me?",
    answer:
      "Yes. Paste the setup prompt into your coding agent. Once you sign in, ask it to publish your site, check the link, or update an existing site.",
  },
  {
    question: "Where are my files stored?",
    answer:
      "Your browser uploads files directly to S3-compatible storage. The API authorizes each upload without handling the file contents.",
  },
  {
    question: "How big can a site be?",
    answer: siteLimits(limits),
  },
  {
    question: "How long do sites stay online?",
    answer:
      "Sites stay online until you take them offline or delete them. You can also set an expiration date.",
  },
  {
    question: "Do I need a build step or any config?",
    answer:
      "Upload your finished site, including index.html. If your project needs a build, run it first. Single-page apps work without extra configuration.",
  },
  {
    question: "Can I run my own redoost?",
    answer:
      "Yes. The source code is MIT licensed. You can self-host with the published container images or Helm chart.",
  },
];

export const Faq = (props: { limits: Limits | null }) => (
  <section class="pb-16">
    <SectionHeading title="Common questions" />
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

export const StartSharing = () => (
  <section class="flex flex-col items-center gap-6 border-t py-14 text-center">
    <h2 class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
      Ready to share something?
    </h2>
    <div class="flex flex-wrap justify-center gap-3">
      <a href="#get-started" class={buttonVariants()}>
        Get started
      </a>
      <a href={repository} class={buttonVariants({ variant: "outline" })}>
        View on GitHub
      </a>
    </div>
  </section>
);
