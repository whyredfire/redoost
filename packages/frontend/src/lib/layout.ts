/** The one page width and side padding. Everything lines up with its edges. */
export const container = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-12";

/** Padding inside a sheet. */
export const inset = "px-4 sm:px-8 lg:px-12";

export const sheet =
  "bg-background rounded-3xl border dark:bg-[color-mix(in_oklab,var(--foreground)_3%,var(--background))]";

/** Where scroll effects run: not on touch screens. Matches the stage variant in globals.css. */
export const stageQuery =
  "(pointer: fine) and (min-width: 48rem) and (min-height: 40rem) and (prefers-reduced-motion: no-preference)";
