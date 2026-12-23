let tabbedAt = Number.NEGATIVE_INFINITY;

document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Tab") {
      tabbedAt = performance.now();
    }
  },
  { capture: true }
);

/** Whether focus just moved by Tab. Browsers also refocus when the window comes back, which must not scroll. */
export const justTabbed = () => performance.now() - tabbedAt < 200;
