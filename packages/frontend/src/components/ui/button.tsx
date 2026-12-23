import type { ComponentProps } from "@solidjs/web";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { press } from "motion";
import { omit } from "solid-js";

import { press as pressed, spring } from "@/components/detent/lib/motion";
import { cn } from "@/lib/cn";
import { animateTo } from "@/lib/motion";

const buttonVariants = cva(
  "rounded-control ease-detent focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 relative inline-flex shrink-0 items-center justify-center gap-2 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow,scale] duration-150 outline-none select-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-45 pointer-coarse:after:absolute [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [a&]:active:scale-[0.97]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.16)]",
        destructive:
          "chip text-danger focus-visible:ring-destructive/20 [--chip-wash:11%] [--chip:var(--danger)] hover:[--chip-wash:17%]",
        outline:
          "bg-surface text-ink shadow-raised hover:shadow-[var(--elev-raised-hover)]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "text-ink-2 hover:bg-surface-2 hover:text-ink active:bg-surface-3",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3 pointer-coarse:after:-inset-1",
        xs: "rounded-chip h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5 pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-[9px] px-3 has-[>svg]:px-2.5 pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5",
        lg: "rounded-row h-10 px-6 has-[>svg]:px-4",
        icon: "size-9 pointer-coarse:after:-inset-1",
        "icon-xs":
          "rounded-chip size-6 pointer-coarse:after:-inset-2.5 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 pointer-coarse:after:-inset-1.5",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const softPress = (element: HTMLButtonElement) => {
  press(element, () => {
    animateTo(element, pressed, spring.smooth);

    return () => {
      animateTo(element, { scale: 1 }, spring.soft);
    };
  });
};

const Button = (
  props: ComponentProps<"button"> & VariantProps<typeof buttonVariants>
) => {
  const others = omit(props, "class", "variant", "size", "ref");

  return (
    <button
      data-slot="button"
      data-variant={props.variant ?? "default"}
      data-size={props.size ?? "default"}
      class={cn(
        buttonVariants({
          variant: props.variant,
          size: props.size,
          className: props.class,
        })
      )}
      {...others}
      ref={[props.ref, softPress]}
    />
  );
};

export { Button, buttonVariants };
