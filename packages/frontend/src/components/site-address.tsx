import { Show } from "solid-js";
import { renderSVG } from "uqr";

import { CopyButton } from "@/components/copy-button";
import { Hint } from "@/components/hint";
import { ExternalLink, QrCode } from "@/components/icons";
import { LiveDot } from "@/components/live-dot";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { siteUrl } from "@/lib/format";

interface SiteAddressProps {
  slug: string;
  live?: boolean;
}

const QrButton = (props: { url: string }) => (
  <Popover>
    <PopoverTrigger
      render={(trigger) => <Button {...trigger} variant="ghost" size="icon" />}
      aria-label="Show QR code"
      title="Show QR code"
    >
      <QrCode />
    </PopoverTrigger>
    <PopoverContent
      side="bottom"
      align="end"
      aria-label="QR code"
      class="w-56 space-y-3 p-3 text-center"
    >
      <img
        src={`data:image/svg+xml,${encodeURIComponent(renderSVG(props.url, { border: 2 }))}`}
        alt={`QR code of ${props.url}`}
        class="aspect-square w-full rounded-lg"
      />
      <p class="text-muted-foreground text-xs">Scan to open it on a phone</p>
    </PopoverContent>
  </Popover>
);

export const SiteAddress = (props: SiteAddressProps) => {
  const url = () => siteUrl(props.slug);
  const live = () => props.live ?? true;

  return (
    <div
      translate="no"
      class="bg-card shadow-raised flex min-h-11 items-center gap-3 rounded-xl py-1 pr-1 pl-4 text-left"
    >
      <LiveDot pulse={live()} off={!live()} />
      <span class="min-w-0 flex-1 truncate py-1.5 font-mono text-sm">
        {url() ?? props.slug}
      </span>
      <Show when={url()}>
        {(href) => (
          <>
            <CopyButton text={href()} label="Copy address" />
            <QrButton url={href()} />
            <Hint label="Open site">
              <a
                href={href()}
                target="_blank"
                rel="noreferrer"
                aria-label="Open site"
                data-slot="button"
                data-variant="ghost"
                data-size="icon"
                class={buttonVariants({ variant: "ghost", size: "icon" })}
              >
                <ExternalLink />
              </a>
            </Hint>
          </>
        )}
      </Show>
    </div>
  );
};
