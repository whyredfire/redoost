import { errorMessage } from "@redoost/shared";
import { Link, useRouter } from "@tanstack/solid-router";
import { createSignal, Show } from "solid-js";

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

const SignInAction = (props: { onDev: () => void }) => (
  <Show
    when={authConfig()}
    fallback={
      <Button disabled class="invisible">
        Sign in
      </Button>
    }
  >
    {(config) => {
      const oidc = () => config().oidc;

      return (
        <Show
          when={oidc()}
          fallback={
            <Show
              when={config().dev}
              fallback={
                <p role="alert" class="text-muted-foreground text-sm">
                  Signing in isn't available right now. Try again in a moment.
                </p>
              }
            >
              <Button onClick={() => props.onDev()}>Sign in as dev user</Button>
            </Show>
          }
        >
          {(provider) => (
            <Button onClick={() => signIn()}>
              <ProviderLogo provider={provider().provider} />
              Sign in with {providerNames[provider().provider]}
            </Button>
          )}
        </Show>
      );
    }}
  </Show>
);

export const SignInButton = () => {
  const router = useRouter();
  const [error, setError] = createSignal("");

  const signInLocally = async () => {
    setError("");

    try {
      await signInAsDev();
      await router.invalidate();
    } catch (error_) {
      setError(errorMessage(error_));
    }
  };

  return (
    <div class="flex flex-col items-center">
      <SignInAction onDev={signInLocally} />
      <p class="text-muted-foreground mt-4 max-w-xs text-xs text-balance">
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
  const router = useRouter();

  const start = async () => {
    if (authConfig()?.oidc) {
      await signIn();

      return;
    }

    await signInAsDev();
    await router.invalidate();
  };

  return (
    <Show when={authConfig()?.oidc || authConfig()?.dev}>
      <Button size="sm" variant="outline" class="ml-1" onClick={start}>
        Sign in
      </Button>
    </Show>
  );
};
