import { createSignal, Show } from "solid-js";

import { Choice } from "@/components/choice";
import { ExpirySelect } from "@/components/expiry-select";
import { Hint } from "@/components/hint";
import { RefreshCw } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { loadToken } from "@/lib/session";

interface NewSiteSettingsProps {
  slug: string | null;
  onSlug: (slug: string) => void;
  expiresAt: string | null;
  onExpiry: (expiresAt: string | null) => void;
  password: string;
  onPassword: (password: string) => void;
  disabled: boolean;
}

export const NewSiteSettings = (props: NewSiteSettingsProps) => {
  const [options, setOptions] = createSignal<string[]>([]);
  const [loading, setLoading] = createSignal(false);

  const suggest = async () => {
    const token = loadToken();

    if (!token) {
      return;
    }

    setLoading(true);

    try {
      const slugs = await api(token).suggestSlugs();
      setOptions(slugs);

      if (slugs[0]) {
        props.onSlug(slugs[0]);
      }
    } catch {
      // WARNING: ignored on purpose, since the server picks an address when publishing
    } finally {
      setLoading(false);
    }
  };

  return (
    <fieldset class="mt-4 space-y-3" disabled={props.disabled}>
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <p class="text-muted-foreground text-sm">Address</p>
          <Show when={options().length > 0}>
            <Hint label="Offer other addresses">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Offer other addresses"
                disabled={loading()}
                onClick={suggest}
              >
                <RefreshCw class={loading() ? "animate-spin" : ""} />
              </Button>
            </Hint>
          </Show>
        </div>
        <Show
          when={options().length > 0}
          fallback={
            <Show
              when={props.slug}
              fallback={
                <p class="text-sm">
                  Picked when you publish, or{" "}
                  <button
                    type="button"
                    class="underline underline-offset-4 disabled:opacity-50"
                    disabled={loading()}
                    onClick={suggest}
                  >
                    choose one
                  </button>
                  .
                </p>
              }
            >
              {(slug) => <p class="font-mono text-sm">{slug()}</p>}
            </Show>
          }
        >
          <Choice
            label="Address"
            options={options().map((slug) => [slug, slug] as const)}
            value={props.slug ?? ""}
            onChange={props.onSlug}
            disabled={props.disabled}
          />
        </Show>
      </div>
      <div class="space-y-1.5">
        <p class="text-muted-foreground text-sm">Expires</p>
        <ExpirySelect
          value={props.expiresAt}
          onChange={props.onExpiry}
          disabled={props.disabled}
        />
      </div>
      <div class="space-y-1.5">
        <label for="site-password" class="text-muted-foreground text-sm">
          Password (optional)
        </label>
        <Input
          id="site-password"
          type="password"
          autocomplete="new-password"
          value={props.password}
          onInput={(event) => props.onPassword(event.currentTarget.value)}
          placeholder="Visitors enter it to open the site"
          maxlength={128}
          disabled={props.disabled}
        />
      </div>
    </fieldset>
  );
};
