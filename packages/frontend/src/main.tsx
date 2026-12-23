import { render } from "@solidjs/web";
import { RouterProvider, createRouter } from "@tanstack/solid-router";

import { startSmoothScroll } from "@/lib/smooth-scroll";
import { UploadProvider } from "@/lib/upload";

import { routeTree } from "./routeTree.gen";

import "../styles/globals.css";

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
});

declare module "@tanstack/solid-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.querySelector("#root");

if (root) {
  render(
    () => (
      <UploadProvider>
        <RouterProvider router={router} />
      </UploadProvider>
    ),
    root
  );
}

void startSmoothScroll(router);
