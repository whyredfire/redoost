import { errorMessage } from "@redoost/shared";
import { Link, useRouter } from "@tanstack/solid-router";
import { createEffect, createSignal, Show } from "solid-js";

import { EmptyState } from "@/components/empty-state";
import { LogIn } from "@/components/icons";
import { ProviderLogo } from "@/components/provider-logo";
import { Button } from "@/components/ui/button";
import { authConfig, providerNames, signIn, signInAsDev } from "@/lib/auth";
import { cn } from "@/lib/cn";

interface SignInPromptProps {
  title: string;
  description: string;
  class?: string;
}

const messageTime = 6000;

const useSignIn = () => {
  const router = useRouter();
  const [error, setError] = createSignal("");

  const start = async () => {
    setError("");

    try {
      if (authConfig()?.dev && !authConfig()?.oidc) {
        await signInAsDev();
        await router.invalidate();
      } else {
        await signIn();
      }
    } catch (error_) {
      setError(errorMessage(error_));
    }
  };

  return { error, setError, start };
};

const provider = () => authConfig()?.oidc?.provider ?? "google";

const SignInLabel = (props: { short?: boolean }) => (
  <Show
    when={!authConfig()?.dev || authConfig()?.oidc}
    fallback="Sign in as dev user"
  >
    <ProviderLogo provider={provider()} />
    <span>
      Sign in
      <span class={cn(props.short && "max-sm:sr-only")}>
        {" "}
        with {providerNames[provider()]}
      </span>
    </span>
  </Show>
);

const SignInTerms = (props: { class?: string }) => (
  <p
    class={cn(
      "text-muted-foreground max-w-xs text-xs text-balance",
      props.class
    )}
  >
    By signing in, you agree to the{" "}
    <Link
      to="/terms"
      class="hover:text-foreground underline underline-offset-4"
    >
      Terms of Service
    </Link>{" "}
    and{" "}
    <Link
      to="/privacy"
      class="hover:text-foreground underline underline-offset-4"
    >
      Privacy Policy
    </Link>
    .
  </p>
);

const SignInButton = () => {
  const { error, start } = useSignIn();

  return (
    <div class="flex flex-col items-center">
      <Button class={cn(!authConfig() && "invisible")} onClick={start}>
        <SignInLabel />
      </Button>
      <SignInTerms class="mt-4" />
      <Show when={error()}>
        <p role="alert" class="text-destructive mt-3 text-sm">
          {error()}
        </p>
      </Show>
    </div>
  );
};

export const SignInPrompt = (props: SignInPromptProps) => (
  <EmptyState
    icon={LogIn}
    title={props.title}
    description={props.description}
    class={cn("justify-center", props.class)}
  >
    <SignInButton />
  </EmptyState>
);

export const HeaderSignIn = () => {
  const { error, setError, start } = useSignIn();

  createEffect(error, (message) => {
    if (!message) {
      return;
    }

    const timer = setTimeout(() => setError(""), messageTime);

    return () => clearTimeout(timer);
  });

  return (
    <div class={cn("relative ml-1", !authConfig() && "invisible")}>
      <Button size="sm" variant="outline" onClick={start}>
        <SignInLabel short />
      </Button>
      <Show when={error()}>
        <p
          role="alert"
          class="bg-popover shadow-float animate-rise absolute top-full right-0 mt-3 w-64 rounded-xl px-4 py-3 text-sm motion-reduce:animate-none"
        >
          {error()}
        </p>
      </Show>
    </div>
  );
};
