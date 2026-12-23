import { errorMessage } from "@redoost/shared";
import type { Provider } from "@redoost/shared";
import { Link, useRouter } from "@tanstack/solid-router";
import { createEffect, createSignal, For, Show } from "solid-js";

import { EmptyState } from "@/components/empty-state";
import { LogIn } from "@/components/icons";
import { ProviderLogo } from "@/components/provider-logo";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  authConfig,
  providerNames,
  signIn,
  signInAsDev,
  signInProviders,
} from "@/lib/auth";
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

  const start = async (provider: Provider) => {
    setError("");

    try {
      if (authConfig()?.dev) {
        await signInAsDev();
        await router.invalidate();
      } else {
        await signIn(provider);
      }
    } catch (error_) {
      setError(errorMessage(error_));
    }
  };

  return { error, setError, start };
};

const SignInLabel = (props: { provider: Provider; short?: boolean }) => (
  <Show when={!authConfig()?.dev} fallback="Sign in as dev user">
    <ProviderLogo provider={props.provider} />
    <span>
      Sign in
      <span class={cn(props.short && "max-sm:sr-only")}>
        {" "}
        with {providerNames[props.provider]}
      </span>
    </span>
  </Show>
);

const SignInTerms = (props: { class?: string; onNavigate?: () => void }) => (
  <p
    class={cn(
      "text-muted-foreground max-w-xs text-xs text-balance",
      props.class
    )}
  >
    By signing in, you agree to the{" "}
    <Link
      to="/terms"
      onClick={() => props.onNavigate?.()}
      class="hover:text-foreground underline underline-offset-4"
    >
      Terms of Service
    </Link>{" "}
    and{" "}
    <Link
      to="/privacy"
      onClick={() => props.onNavigate?.()}
      class="hover:text-foreground underline underline-offset-4"
    >
      Privacy Policy
    </Link>
    .
  </p>
);

export const SignInButtons = () => {
  const { error, start } = useSignIn();

  return (
    <div class="flex flex-col items-center">
      <div class={cn("flex flex-col gap-2", !authConfig() && "invisible")}>
        <For each={signInProviders()}>
          {(provider, index) => (
            <Button
              variant={index() === 0 ? "default" : "outline"}
              onClick={() => start(provider)}
            >
              <SignInLabel provider={provider} />
            </Button>
          )}
        </For>
      </div>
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
    <SignInButtons />
  </EmptyState>
);

export const HeaderSignIn = () => {
  const { error, setError, start } = useSignIn();
  const [open, setOpen] = createSignal(false);

  createEffect(error, (message) => {
    if (!message) {
      return;
    }

    const timer = setTimeout(() => setError(""), messageTime);

    return () => clearTimeout(timer);
  });

  return (
    <div class={cn("relative ml-1", !authConfig() && "invisible")}>
      <Show
        when={signInProviders().length > 1}
        fallback={
          <For each={signInProviders()}>
            {(provider) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => start(provider)}
              >
                <SignInLabel provider={provider} short />
              </Button>
            )}
          </For>
        }
      >
        <Popover open={open()} onOpenChange={setOpen}>
          <PopoverTrigger
            render={(trigger) => (
              <Button {...trigger} size="sm" variant="outline" />
            )}
          >
            Sign in
          </PopoverTrigger>
          <PopoverContent
            side="bottom"
            align="end"
            aria-label="Sign in"
            class="w-60 p-1"
          >
            <For each={signInProviders()}>
              {(provider) => (
                <Button
                  variant="ghost"
                  class="w-full justify-start"
                  onClick={() => {
                    setOpen(false);
                    void start(provider);
                  }}
                >
                  <ProviderLogo provider={provider} />
                  Continue with {providerNames[provider]}
                </Button>
              )}
            </For>
            <SignInTerms
              class="mt-1 border-t px-3 py-2.5"
              onNavigate={() => setOpen(false)}
            />
          </PopoverContent>
        </Popover>
      </Show>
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
