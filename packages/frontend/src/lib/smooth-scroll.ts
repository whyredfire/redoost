import type { AnyRouter } from "@tanstack/solid-router";

import "locomotive-scroll/locomotive-scroll.css";

// WARNING: it skips the scroll event of a jump made right after its glide is stopped
const resync = () =>
  requestAnimationFrame(() =>
    requestAnimationFrame(() => dispatchEvent(new Event("scroll")))
  );

export const startSmoothScroll = async (router: AnyRouter) => {
  if (
    matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches
  ) {
    return;
  }

  const { default: LocomotiveScroll } = await import("locomotive-scroll");

  const smooth = new LocomotiveScroll({
    lenisOptions: {
      lerp: 0.09,
      autoToggle: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    },
  });

  const stopGlide = () => {
    smooth.scrollTo(scrollY, { immediate: true });
    resync();
  };

  router.subscribe("onBeforeNavigate", stopGlide);
  router.subscribe("onRendered", resync);

  // WARNING: without this the glide pulls the page back from a key press or a drag of the scrollbar
  addEventListener("keydown", stopGlide, { capture: true });
  addEventListener("pointerdown", stopGlide, { capture: true });
};
