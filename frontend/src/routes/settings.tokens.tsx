import { createFileRoute, useRouter } from "@tanstack/solid-router";
import { Show } from "solid-js";

import { LoadError } from "@/components/load-error";
import { NewTokenDialog } from "@/components/new-token-dialog";
import { SettingsSection } from "@/components/settings-section";
import { TokenList } from "@/components/token-list";
import { api } from "@/lib/api";
import { loadSignedIn, loadToken } from "@/lib/session";

const TokenSettings = () => {
  const loaded = Route.useLoaderData();
  const tokens = () => loaded() ?? [];
  const router = useRouter();

  const revoke = async (id: string) => {
    const token = loadToken();

    if (!token) {
      throw new Error("Sign in again to revoke this token.");
    }

    await api(token).revokeToken(id);
    await router.invalidate();
  };

  return (
    <SettingsSection
      title="API tokens"
      description="Where you're signed in from the CLI, and tokens for pipelines to publish with."
      action={<NewTokenDialog onCreated={() => router.invalidate()} />}
    >
      <Show
        when={tokens().length > 0}
        fallback={
          <p class="text-muted-foreground rounded-xl border px-4 py-6 text-center text-sm">
            No tokens yet. Sign in from the CLI, or make one for a pipeline.
          </p>
        }
      >
        <TokenList tokens={tokens()} onRevoke={revoke} />
      </Show>
    </SettingsSection>
  );
};

export const Route = createFileRoute("/settings/tokens")({
  loader: () => loadSignedIn((token) => api(token).listTokens()),
  head: () => ({ meta: [{ title: "API tokens · redoost" }] }),
  component: TokenSettings,
  errorComponent: () => <LoadError message="Your tokens couldn't be loaded." />,
});
