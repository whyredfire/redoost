import { createFileRoute, redirect } from "@tanstack/solid-router";

export const Route = createFileRoute("/settings/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", search: true, replace: true });
  },
});
