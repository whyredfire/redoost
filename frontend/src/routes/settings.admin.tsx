import { formatBytes, online } from "@redoost/shared";
import type { AdminUser } from "@redoost/shared";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/solid-router";
import { For, Show, createSignal } from "solid-js";

import { ConfirmButton } from "@/components/confirm-button";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatDate, siteUrl } from "@/lib/format";
import { loadSignedIn, loadToken } from "@/lib/session";

const signedInApi = () => {
  const token = loadToken();

  if (!token) {
    throw new Error("Sign in again to do this.");
  }

  return api(token);
};

const linkButton = "hover:text-foreground underline underline-offset-2";

const gib = 1024 ** 3;

const inGib = (bytes: number) => String(Number((bytes / gib).toFixed(3)));

const LimitButton = (props: {
  user: AdminUser;
  serverLimit: number;
  onChange: () => Promise<void>;
}) => {
  const [value, setValue] = createSignal(
    props.user.storage_limit === null ? "" : inGib(props.user.storage_limit)
  );

  const save = async () => {
    const text = value().trim();
    const size = Number(text);

    if (text && !(Number.isFinite(size) && size >= 0)) {
      throw new Error("Enter a size in GiB, or leave it empty.");
    }

    await signedInApi().adminChangeUser(props.user.id, {
      storage_limit: text ? Math.round(size * gib) : null,
    });
    await props.onChange();
  };

  return (
    <ConfirmButton
      question={`Change ${props.user.email ?? "this user"}'s storage limit?`}
      warning={`In GiB. Leave it empty for this server's limit, ${formatBytes(props.serverLimit)}. Uploads over the limit are refused; what's stored stays.`}
      action="Change limit"
      onConfirm={save}
      details={
        <Input
          type="number"
          min="0"
          step="any"
          inputmode="decimal"
          aria-label="Storage limit in GiB"
          placeholder={inGib(props.serverLimit)}
          value={value()}
          onInput={(event) => setValue(event.currentTarget.value)}
        />
      }
      as="button"
      type="button"
      class={linkButton}
    >
      Change limit
    </ConfirmButton>
  );
};

const UserRow = (props: {
  user: AdminUser;
  limit: number;
  onChange: () => Promise<void>;
}) => (
  <li class="space-y-1.5 px-4 py-3">
    <div class="flex items-baseline justify-between gap-4">
      <span class="truncate">
        {props.user.name ?? props.user.email ?? props.user.id}
        <Show when={props.user.name && props.user.email}>
          <span class="text-muted-foreground"> · {props.user.email}</span>
        </Show>
      </span>
      <span class="text-muted-foreground shrink-0 font-mono">
        {formatBytes(props.user.used)} of {formatBytes(props.user.limit)}
        {props.user.storage_limit === null ? "" : " (custom)"}
      </span>
    </div>
    <div class="bg-muted h-1 overflow-hidden rounded-full">
      <div
        class="bg-brand h-full rounded-full"
        style={{
          width: `${props.user.limit ? Math.min((props.user.used / props.user.limit) * 100, 100) : 100}%`,
        }}
      />
    </div>
    <p class="text-muted-foreground text-xs">
      Joined {formatDate(props.user.created_at)} ·{" "}
      {props.user.last_seen_at
        ? `Last active ${formatDate(props.user.last_seen_at)}`
        : "Never active"}{" "}
      · {props.user.sites.length}{" "}
      {props.user.sites.length === 1 ? "site" : "sites"}
      {" · "}
      <LimitButton
        user={props.user}
        serverLimit={props.limit}
        onChange={props.onChange}
      />
      <Show when={!props.user.admin}>
        {" · "}
        <ConfirmButton
          question={`Delete ${props.user.email ?? "this user"}?`}
          warning="Their account, sites, files, and tokens are deleted. This can't be undone."
          action="Delete user"
          onConfirm={async () => {
            await signedInApi().adminDeleteUser(props.user.id);
            await props.onChange();
          }}
          as="button"
          type="button"
          class={linkButton}
        >
          Delete user
        </ConfirmButton>
      </Show>
    </p>
    <Show when={props.user.sites.length > 0}>
      <ul class="text-muted-foreground space-y-0.5 pt-1 text-xs">
        <For each={props.user.sites}>
          {(site) => (
            <li class="flex justify-between gap-4">
              <a
                href={siteUrl(site.slug) ?? undefined}
                target="_blank"
                rel="noreferrer"
                class="truncate font-mono hover:underline"
              >
                {site.slug}
                {online(site) ? "" : " (offline)"}
              </a>
              <span class="shrink-0">
                <span class="font-mono">
                  {formatBytes(site.storage_size)} · {site.version_count}v
                </span>
                {" · "}
                <ConfirmButton
                  question={`${site.enabled ? "Take" : "Bring"} ${site.slug} ${site.enabled ? "offline" : "online"}?`}
                  warning={
                    site.enabled
                      ? "Visitors get an error page until it's brought back online. Its owner can bring it back too."
                      : "Visitors can reach it again."
                  }
                  action={site.enabled ? "Take offline" : "Bring online"}
                  onConfirm={async () => {
                    await signedInApi().adminChangeSite(
                      site.slug,
                      !site.enabled
                    );
                    await props.onChange();
                  }}
                  as="button"
                  type="button"
                  class={linkButton}
                >
                  {site.enabled ? "Take offline" : "Bring online"}
                </ConfirmButton>
                {" · "}
                <ConfirmButton
                  question={`Delete ${site.slug}?`}
                  warning="The site and every kept version are deleted. This can't be undone."
                  action="Delete site"
                  onConfirm={async () => {
                    await signedInApi().adminDeleteSite(site.slug);
                    await props.onChange();
                  }}
                  as="button"
                  type="button"
                  class={linkButton}
                >
                  Delete
                </ConfirmButton>
              </span>
            </li>
          )}
        </For>
      </ul>
    </Show>
  </li>
);

interface AdminSearch {
  q?: string;
  page?: number;
}

const AdminSettings = () => {
  const loaded = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const reload = () => router.invalidate();
  const page = () => search().page ?? 1;
  let searchBox!: HTMLInputElement;

  const show = (next: AdminSearch) =>
    navigate({ search: { q: next.q || undefined, page: next.page } });

  return (
    <Show when={loaded()}>
      {(data) => {
        const stats = () => data().stats;
        const overview = () => data().overview;

        const totals = () => [
          { label: "Users", value: stats().users.toLocaleString() },
          {
            label: "Active in the last 30 days",
            value: stats().active_users.toLocaleString(),
          },
          { label: "Sites", value: stats().sites.toLocaleString() },
          {
            label: "Sites online",
            value: stats().sites_online.toLocaleString(),
          },
          { label: "Storage used", value: formatBytes(stats().storage_used) },
        ];

        const first = () => (page() - 1) * overview().page_size;
        const last = () => first() + overview().users.length;

        return (
          <div class="space-y-10">
            <SettingsSection
              title="Overview"
              description="Everyone on this server."
            >
              <dl class="bg-card shadow-raised divide-y rounded-xl text-sm">
                <For each={totals()}>
                  {(row) => (
                    <div class="flex justify-between gap-4 px-4 py-3">
                      <dt class="text-muted-foreground">{row.label}</dt>
                      <dd class="font-mono">{row.value}</dd>
                    </div>
                  )}
                </For>
              </dl>
            </SettingsSection>

            <SettingsSection
              title="Users"
              description="Most storage first, with every published site."
            >
              <search>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    show({ q: searchBox.value.trim() });
                  }}
                >
                  <Input
                    ref={searchBox}
                    type="search"
                    aria-label="Search users"
                    placeholder="Search by email, name, or site address"
                    value={search().q ?? ""}
                  />
                </form>
              </search>
              <Show
                when={overview().users.length > 0}
                fallback={
                  <p class="text-muted-foreground rounded-xl border px-4 py-6 text-center text-sm">
                    {search().q ? "No users match." : "No users on this page."}
                  </p>
                }
              >
                <ul class="bg-card shadow-raised divide-y rounded-xl text-sm">
                  <For each={overview().users}>
                    {(user) => (
                      <UserRow
                        user={user}
                        limit={overview().limit}
                        onChange={reload}
                      />
                    )}
                  </For>
                </ul>
              </Show>
              <Show
                when={overview().total > overview().page_size || page() > 1}
              >
                <div class="text-muted-foreground flex items-center justify-between gap-4 text-sm">
                  <span>
                    {overview().users.length > 0
                      ? `${first() + 1}–${last()} of ${overview().total.toLocaleString()}`
                      : ""}
                  </span>
                  <div class="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page() === 1}
                      onClick={() => show({ q: search().q, page: page() - 1 })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={last() >= overview().total}
                      onClick={() => show({ q: search().q, page: page() + 1 })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </Show>
            </SettingsSection>
          </div>
        );
      }}
    </Show>
  );
};

const isString = (value: unknown): value is string => typeof value === "string";

const isLaterPage = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) > 1;

export const Route = createFileRoute("/settings/admin")({
  validateSearch: (search) =>
    ({
      q: isString(search.q) && search.q ? search.q : undefined,
      page: isLaterPage(search.page) ? search.page : undefined,
    }) satisfies AdminSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    loadSignedIn(async (token) => {
      const [stats, overview] = await Promise.all([
        api(token).adminStats(),
        api(token).adminUsers(deps),
      ]);

      return { stats, overview };
    }),
  head: () => ({ meta: [{ title: "Admin · redoost" }] }),
  component: AdminSettings,
  errorComponent: () => (
    <p role="alert" class="text-destructive text-sm">
      Users couldn't be loaded. Only admins can see this page.
    </p>
  ),
});
