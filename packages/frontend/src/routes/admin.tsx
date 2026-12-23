import { formatBytes, online } from "@redoost/shared";
import type { AdminUser, Deployment } from "@redoost/shared";
import type { JSX } from "@solidjs/web";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/solid-router";
import { For, Show, createSignal } from "solid-js";

import { ConfirmButton } from "@/components/confirm-button";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  HardDrive,
  Pencil,
  Power,
  Search,
  Trash2,
  Users,
} from "@/components/icons";
import type { LucideIcon } from "@/components/icons";
import { LiveDot } from "@/components/live-dot";
import { LoadError } from "@/components/load-error";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { indicatorColor } from "@/components/storage-usage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { UserAvatar } from "@/components/user-avatar";
import { api, signedInApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate, siteUrl } from "@/lib/format";
import { loadSignedIn } from "@/lib/session";

const gib = 1024 ** 3;

const inGib = (bytes: number) => String(Number((bytes / gib).toFixed(3)));

const percentOf = (used: number, limit: number) =>
  limit ? Math.min((used / limit) * 100, 100) : 100;

const plural = (count: number, word: string) =>
  `${count.toLocaleString()} ${count === 1 ? word : `${word}s`}`;

const Badge = (props: { children: JSX.Element; class?: string }) => (
  <span
    class={cn(
      "chip chip-plain text-ink-2 rounded-chip inline-flex shrink-0 items-center px-1.5 py-px font-sans text-[11px] font-medium",
      props.class
    )}
  >
    {props.children}
  </span>
);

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
      tone="default"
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
      variant="outline"
      size="sm"
    >
      <Pencil />
      Change limit
    </ConfirmButton>
  );
};

const SiteRow = (props: {
  site: Deployment;
  onChange: () => Promise<void>;
}) => (
  <li class="hover:bg-muted/40 flex items-center gap-3 py-2 pr-2 pl-3 transition-colors">
    <LiveDot off={!online(props.site)} />
    <div class="min-w-0 flex-1">
      <a
        href={siteUrl(props.site.slug) ?? undefined}
        target="_blank"
        rel="noreferrer"
        class="block w-fit max-w-full truncate font-mono text-sm hover:underline"
      >
        {props.site.slug}
      </a>
      <p class="text-muted-foreground truncate font-mono text-xs">
        {formatBytes(props.site.storage_size)} ·{" "}
        {plural(props.site.version_count, "version")} ·{" "}
        {formatDate(props.site.created_at)}
      </p>
    </div>
    <Show when={props.site.suspended}>
      <Badge class="text-danger [--chip-bg:none] [--chip:var(--danger)]">
        Taken offline
      </Badge>
    </Show>
    <ConfirmButton
      label={props.site.suspended ? "Bring online" : "Take offline"}
      question={`${props.site.suspended ? "Bring" : "Take"} ${props.site.slug} ${props.site.suspended ? "online" : "offline"}?`}
      warning={
        props.site.suspended
          ? "Its owner can put it online again."
          : "Visitors get an error page until an admin brings it back. Its owner can't."
      }
      action={props.site.suspended ? "Bring online" : "Take offline"}
      tone={props.site.suspended ? "default" : "destructive"}
      onConfirm={async () => {
        await signedInApi().adminChangeSite(
          props.site.slug,
          props.site.suspended
        );
        await props.onChange();
      }}
      variant="ghost"
      size="icon-sm"
      aria-label={`${props.site.suspended ? "Bring" : "Take"} ${props.site.slug} ${props.site.suspended ? "online" : "offline"}`}
    >
      <Power />
    </ConfirmButton>
    <ConfirmButton
      label="Delete site"
      question={`Delete ${props.site.slug}?`}
      warning="The site and every kept version are deleted. This can't be undone."
      action="Delete site"
      onConfirm={async () => {
        await signedInApi().adminDeleteSite(props.site.slug);
        await props.onChange();
      }}
      variant="ghost"
      size="icon-sm"
      class="hover:text-danger"
      aria-label={`Delete ${props.site.slug}`}
    >
      <Trash2 />
    </ConfirmButton>
  </li>
);

const UserRow = (props: {
  user: AdminUser;
  limit: number;
  onChange: () => Promise<void>;
}) => {
  const percentage = () => percentOf(props.user.used, props.user.limit);

  return (
    <li>
      <details class="group">
        <summary class="hover:bg-muted/40 grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors sm:grid-cols-[auto_minmax(0,1fr)_10rem_5rem_auto] sm:gap-x-4 [&::-webkit-details-marker]:hidden">
          <UserAvatar user={props.user} class="size-9" />
          <div class="min-w-0">
            <p class="flex items-center gap-2 text-sm font-medium">
              <span class="truncate">
                {props.user.name ?? props.user.email ?? props.user.id}
              </span>
              <Show when={props.user.admin}>
                <Badge class="text-brand [--chip-bg:none] [--chip:var(--brand)]">
                  Admin
                </Badge>
              </Show>
            </p>
            <p class="text-muted-foreground truncate text-xs">
              <Show when={props.user.name && props.user.email}>
                {props.user.email} ·{" "}
              </Show>
              {props.user.last_seen_at
                ? `Active ${formatDate(props.user.last_seen_at)}`
                : "Never active"}
            </p>
          </div>
          <div class="col-span-full row-start-2 space-y-1.5 sm:col-span-1 sm:row-start-auto">
            <p class="flex justify-between gap-2 font-mono text-xs">
              <span>{formatBytes(props.user.used)}</span>
              <span class="text-muted-foreground">
                {formatBytes(props.user.limit)}
              </span>
            </p>
            <Progress
              value={props.user.used > 0 ? Math.max(percentage(), 2) : 0}
              class={cn("h-1.5", indicatorColor(percentage()))}
              aria-label={`${props.user.email ?? "User"}'s storage used`}
            />
          </div>
          <span class="text-muted-foreground hidden text-right font-mono text-xs sm:block">
            {plural(props.user.sites.length, "site")}
          </span>
          <ChevronDown class="text-muted-foreground size-4 transition-transform group-open:rotate-180" />
        </summary>

        <div class="bg-muted/30 space-y-4 border-t px-4 py-4 sm:pl-17">
          <dl class="grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-4">
            <div>
              <dt class="text-muted-foreground">Joined</dt>
              <dd class="mt-0.5">{formatDate(props.user.created_at)}</dd>
            </div>
            <div>
              <dt class="text-muted-foreground">Last active</dt>
              <dd class="mt-0.5">
                {props.user.last_seen_at
                  ? formatDate(props.user.last_seen_at)
                  : "Never"}
              </dd>
            </div>
            <div>
              <dt class="text-muted-foreground">Storage limit</dt>
              <dd class="mt-0.5 flex items-center gap-1.5">
                {formatBytes(props.user.limit)}
                <Show when={props.user.storage_limit !== null}>
                  <Badge>Custom</Badge>
                </Show>
              </dd>
            </div>
            <div>
              <dt class="text-muted-foreground">Used</dt>
              <dd class="mt-0.5">{Number(percentage().toFixed(1))}%</dd>
            </div>
          </dl>

          <Show
            when={props.user.sites.length > 0}
            fallback={
              <p class="text-muted-foreground text-xs">No sites published.</p>
            }
          >
            <ul class="bg-card shadow-raised divide-y overflow-hidden rounded-xl">
              <For each={props.user.sites}>
                {(site) => <SiteRow site={site} onChange={props.onChange} />}
              </For>
            </ul>
          </Show>

          <div class="flex flex-wrap gap-2">
            <LimitButton
              user={props.user}
              serverLimit={props.limit}
              onChange={props.onChange}
            />
            <Show when={!props.user.admin}>
              <ConfirmButton
                question={`Delete ${props.user.email ?? "this user"}?`}
                warning="Their account, sites, files, and tokens are deleted. This can't be undone."
                action="Delete user"
                onConfirm={async () => {
                  await signedInApi().adminDeleteUser(props.user.id);
                  await props.onChange();
                }}
                variant="destructive"
                size="sm"
              >
                <Trash2 />
                Delete user
              </ConfirmButton>
            </Show>
          </div>
        </div>
      </details>
    </li>
  );
};

const StatTile = (props: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
}) => (
  <div class="bg-card shadow-raised rounded-card space-y-3 p-4">
    <p class="text-muted-foreground flex items-center gap-2 text-xs font-medium">
      <props.icon class="size-3.5" />
      {props.label}
    </p>
    <p class="text-2xl font-semibold tracking-tight tabular-nums">
      {props.value}
    </p>
    <p class="text-muted-foreground text-xs">{props.detail}</p>
  </div>
);

interface AdminSearch {
  q?: string;
  page?: number;
}

const AdminPage = () => {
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
    <>
      <PageHeading title="Admin">
        Everyone on this server, and their sites.
      </PageHeading>
      <Show
        when={loaded()}
        fallback={
          <SignInPrompt
            title="Sign in to see this server"
            description="Admins see every user, their sites, and their storage here."
          />
        }
      >
        {(data) => {
          const stats = () => data().stats;
          const overview = () => data().overview;

          const offline = () => stats().sites - stats().sites_online;

          const first = () => (page() - 1) * overview().page_size;
          const last = () => first() + overview().users.length;

          return (
            <div class="space-y-10">
              <SettingsSection
                title="Overview"
                description="Everyone on this server."
              >
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <StatTile
                    icon={Users}
                    label="Users"
                    value={stats().users.toLocaleString()}
                    detail={`${stats().active_users.toLocaleString()} active in the last 30 days`}
                  />
                  <StatTile
                    icon={Globe}
                    label="Sites"
                    value={stats().sites.toLocaleString()}
                    detail={
                      offline() > 0
                        ? `${stats().sites_online.toLocaleString()} online, ${offline().toLocaleString()} offline`
                        : "All online"
                    }
                  />
                  <StatTile
                    icon={HardDrive}
                    label="Storage used"
                    value={formatBytes(stats().storage_used)}
                    detail={`${formatBytes(overview().limit)} per user by default`}
                  />
                </div>
              </SettingsSection>

              <SettingsSection
                title="Users"
                description="Most storage first. Open a user to manage their sites and limit."
              >
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <search class="sm:max-w-xs sm:flex-1">
                    <form
                      class="relative"
                      onSubmit={(event) => {
                        event.preventDefault();
                        show({ q: searchBox.value.trim() });
                      }}
                    >
                      <Search class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                      <Input
                        ref={searchBox}
                        type="search"
                        class="pl-9"
                        aria-label="Search users"
                        placeholder="Email, name, or site address…"
                        value={search().q ?? ""}
                      />
                    </form>
                  </search>
                  <p class="text-muted-foreground text-xs">
                    {search().q
                      ? `${plural(overview().total, "user")} matching “${search().q}”`
                      : plural(overview().total, "user")}
                  </p>
                </div>
                <Show
                  when={overview().users.length > 0}
                  fallback={
                    <p class="text-muted-foreground rounded-xl border border-dashed px-4 py-10 text-center text-sm">
                      {search().q
                        ? "No users match."
                        : "No users on this page."}
                    </p>
                  }
                >
                  <div class="bg-card shadow-raised overflow-hidden rounded-xl">
                    <div class="text-muted-foreground hidden grid-cols-[2.25rem_minmax(0,1fr)_10rem_5rem_1rem] gap-x-4 border-b px-4 py-2 text-[11px] font-medium tracking-wide uppercase sm:grid">
                      <span class="col-span-2">User</span>
                      <span>Storage</span>
                      <span class="text-right">Sites</span>
                    </div>
                    <ul class="divide-y">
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
                  </div>
                </Show>
                <Show
                  when={overview().total > overview().page_size || page() > 1}
                >
                  <div class="text-muted-foreground flex items-center justify-between gap-4 text-xs">
                    <span>
                      {overview().users.length > 0
                        ? `${first() + 1}–${last()} of ${overview().total.toLocaleString()}`
                        : ""}
                    </span>
                    <div class="flex gap-1">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Previous page"
                        disabled={page() === 1}
                        onClick={() =>
                          show({ q: search().q, page: page() - 1 })
                        }
                      >
                        <ChevronLeft />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Next page"
                        disabled={last() >= overview().total}
                        onClick={() =>
                          show({ q: search().q, page: page() + 1 })
                        }
                      >
                        <ChevronRight />
                      </Button>
                    </div>
                  </div>
                </Show>
              </SettingsSection>
            </div>
          );
        }}
      </Show>
    </>
  );
};

const isString = (value: unknown): value is string => typeof value === "string";

const isLaterPage = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) > 1;

export const Route = createFileRoute("/admin")({
  validateSearch: (search) => {
    const validated: AdminSearch = {
      q: isString(search.q) && search.q ? search.q : undefined,
      page: isLaterPage(search.page) ? search.page : undefined,
    };

    return validated;
  },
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
  component: AdminPage,
  errorComponent: () => (
    <LoadError message="Users couldn't be loaded. Only admins can see this page." />
  ),
});
