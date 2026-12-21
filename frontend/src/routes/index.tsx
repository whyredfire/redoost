import { Link, Navigate, createFileRoute } from "@tanstack/solid-router";
import { Show } from "solid-js";

import { AddressPreview } from "@/components/address-preview";
import { FolderDrop } from "@/components/folder-drop";
import { HeroSnippets } from "@/components/hero-snippets";
import {
  Benefits,
  Faq,
  Features,
  HowItWorks,
} from "@/components/landing-sections";
import { SignInButton } from "@/components/sign-in-prompt";
import { SiteList } from "@/components/site-list";
import { TerminalSection } from "@/components/terminal-section";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { inset } from "@/lib/layout";
import { usePageDrop } from "@/lib/page-drop";
import { loadSignedIn, useToken } from "@/lib/session";
import { useUpload } from "@/lib/upload";

const LandingPage = () => {
  const upload = useUpload();
  const loaded = Route.useLoaderData();

  const recent = () =>
    (loaded() ?? [])
      .toSorted((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 3);

  const token = useToken();
  const signedOut = () => !token();

  const dragging = usePageDrop(
    () => true,
    (files) =>
      signedOut()
        ? upload.showError("Sign in first, then drop your site again.")
        : upload.selectFiles(files)
  );

  return (
    <Show
      when={upload.files.length === 0}
      fallback={<Navigate to="/publish" replace />}
    >
      <div class="flex flex-1 flex-col">
        <Show when={upload.session && upload.stage !== "ready"}>
          <p class={cn(inset, "bg-muted/60 border-b py-3 text-sm")}>
            Select the same files to resume{" "}
            <span class="font-mono">{upload.session?.deployment.slug}</span>, or{" "}
            <button
              type="button"
              class="underline underline-offset-4"
              onClick={() => upload.startOver()}
            >
              start over
            </button>
            .
          </p>
        </Show>
        <Show when={upload.target && !upload.session}>
          <p class={cn(inset, "bg-muted/60 border-b py-3 text-sm")}>
            Select the new version of{" "}
            <span class="font-mono">{upload.target}</span> to update it, or{" "}
            <button
              type="button"
              class="underline underline-offset-4"
              onClick={() => upload.startOver()}
            >
              publish a new site
            </button>{" "}
            instead.
          </p>
        </Show>
        <div
          class={cn(
            "flex flex-col",
            signedOut() ? "min-h-[calc(100svh-3.5rem)] pb-14" : "min-h-[60svh]"
          )}
        >
          <div class="relative isolate flex flex-1 flex-col">
            <div
              aria-hidden="true"
              class="absolute inset-0 -z-10 bg-[radial-gradient(45%_40%_at_50%_45%,color-mix(in_oklch,var(--brand)_9%,transparent),transparent)]"
            />
            <Show when={signedOut()}>
              <HeroSnippets />
            </Show>
            <FolderDrop
              class="flex-1 rounded-none bg-transparent shadow-none"
              heading
              prompt={
                <>
                  <span class="pointer-coarse:hidden">Drop a folder.</span>
                  <span class="hidden pointer-coarse:inline">
                    Pick a folder.
                  </span>
                  <br />
                  <span class="text-muted-foreground">Get an address.</span>
                </>
              }
              hint="Publish a built site, a zip, or a single HTML file. No build step, no config, and it stays online until you take it down."
              actions={signedOut() ? <SignInButton /> : undefined}
              footer={
                signedOut() ? (
                  <AddressPreview class="mt-8 w-full max-w-lg" />
                ) : undefined
              }
              dragging={dragging()}
              limits={upload.limits}
              error={upload.message}
              checks={upload.checks}
              onFiles={upload.selectFiles}
              onError={upload.showError}
              onDismiss={upload.clearFiles}
            />
          </div>
          <Show when={signedOut()}>
            <Benefits />
          </Show>
        </div>
        <Show when={signedOut()}>
          <HowItWorks />
          <Features />
        </Show>
        <Show when={!signedOut() && recent().length > 0}>
          <section class={cn(inset, "space-y-4 border-t py-14")}>
            <div class="flex items-baseline justify-between gap-4">
              <h2 class="text-2xl font-semibold tracking-tight">
                Recent sites
              </h2>
              <Link
                to="/sites"
                class="text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline"
              >
                All sites
              </Link>
            </div>
            <SiteList sites={recent()} />
          </section>
        </Show>
        <TerminalSection />
        <Show when={signedOut()}>
          <Faq limits={upload.limits} />
        </Show>
      </div>
    </Show>
  );
};

export const Route = createFileRoute("/")({
  loader: () => loadSignedIn((token) => api(token).listDeployments()),
  component: LandingPage,
});
