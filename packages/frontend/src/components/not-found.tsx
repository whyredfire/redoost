import { Link, useLocation } from "@tanstack/solid-router";

import { PageHeading } from "@/components/page-heading";
import { buttonVariants } from "@/components/ui/button";

export const NotFound = () => {
  const pathname = useLocation({ select: (location) => location.pathname });

  return (
    <>
      <PageHeading title="Page not found">
        There's nothing at this address.
      </PageHeading>
      <p class="bg-muted/40 truncate rounded-xl border px-4 py-3 font-mono text-sm">
        <span class="text-brand">404</span> {pathname()}
      </p>
      <Link to="/" class={buttonVariants({ className: "mt-6" })}>
        Publish a site
      </Link>
    </>
  );
};
