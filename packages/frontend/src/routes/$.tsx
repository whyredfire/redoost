import { createFileRoute } from "@tanstack/solid-router";

import { NotFound } from "@/components/not-found";

export const Route = createFileRoute("/$")({
  head: () => ({ meta: [{ title: "Page not found · redoost" }] }),
  component: NotFound,
});
