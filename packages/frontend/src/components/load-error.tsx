import { useRouter } from "@tanstack/solid-router";

import { Button } from "@/components/ui/button";

/** A route's error, with a way to load it again. */
export const LoadError = (props: { message: string }) => {
  const router = useRouter();

  return (
    <div role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">{props.message}</p>
      <Button variant="outline" size="sm" onClick={() => router.invalidate()}>
        Try again
      </Button>
    </div>
  );
};
