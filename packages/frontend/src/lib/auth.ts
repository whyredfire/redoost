import { ApiError } from "@redoost/shared";
import type { AuthConfig, Provider, SignedIn, User } from "@redoost/shared";
import { createSignal } from "solid-js";

import { api, signedInApi } from "./api";
import {
  clearSession,
  clearToken,
  loadToken,
  saveToken,
  tokenKey,
} from "./session";

export const providerNames: Record<Provider, string> = {
  google: "Google",
  github: "GitHub",
};

const signInKey = "redoost.sign-in";
const redirectUri = `${location.origin}/auth/callback`;

const loadAuthConfig = async () => {
  try {
    return await api().authConfig();
  } catch {
    return { oidc: null, dev: false } satisfies AuthConfig;
  }
};

const [user, setUser] = createSignal<User | null>(null);

/** Who's signed in, once /me has answered. */
export const signedInUser = user;

const saveSignIn = (signedIn: SignedIn) => {
  setUser(signedIn.user);
  saveToken(signedIn.token);
};

const checkToken = async () => {
  const token = loadToken();

  if (!token) {
    setUser(null);

    return;
  }

  try {
    setUser(await api(token).me());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearToken();
      setUser(null);
    }
  }
};

const [config, setConfig] = createSignal<AuthConfig | null>(null);

/** How people sign in; null until the API answers. */
export const authConfig = config;

const configured = (loaded: AuthConfig | null) =>
  [loaded?.oidc, loaded?.github].filter((entry) => !!entry);

/** Who people can sign in with; Google until the API says otherwise. */
export const signInProviders = () => {
  const providers = configured(authConfig()).map(({ provider }) => provider);

  return providers.length > 0 ? providers : (["google"] satisfies Provider[]);
};

void loadAuthConfig().then(setConfig);

void checkToken();

addEventListener("storage", (event) => {
  if (
    event instanceof StorageEvent &&
    (event.key === tokenKey || event.key === null)
  ) {
    void checkToken();
  }
});

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/[=]+$/u, "");

const randomString = () =>
  base64url(crypto.getRandomValues(new Uint8Array(32)));

const providerConfig = (provider: Provider) =>
  configured(authConfig()).find((entry) => entry.provider === provider);

export const signIn = async (provider: Provider) => {
  let chosen = providerConfig(provider);

  if (!chosen) {
    const latest = await loadAuthConfig();
    setConfig(latest);
    chosen = configured(latest).find((entry) => entry.provider === provider);
  }

  if (!chosen) {
    throw new Error(
      "Signing in isn't available right now. Try again in a moment."
    );
  }

  const state = randomString();
  const verifier = randomString();

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );

  sessionStorage.setItem(
    signInKey,
    JSON.stringify({
      provider,
      state,
      verifier,
      returnTo: location.href.startsWith(redirectUri) ? "/" : location.pathname,
    })
  );

  const url = new URL(chosen.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: chosen.client_id,
    redirect_uri: redirectUri,
    scope: chosen.scope,
    state,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: "S256",
  }).toString();
  location.assign(url);
};

export interface Callback {
  code?: string;
  state?: string;
  error?: string;
}

export const finishSignIn = async ({ code, state, error }: Callback) => {
  const saved = sessionStorage.getItem(signInKey);
  sessionStorage.removeItem(signInKey);

  if (error) {
    throw new Error("Sign-in was cancelled or denied.");
  }

  const started: {
    provider: Provider;
    state: string;
    verifier: string;
    returnTo: string;
  } | null = saved ? JSON.parse(saved) : null;

  if (!code || !started || started.state !== state) {
    throw new Error("This sign-in link has expired. Sign in again.");
  }

  saveSignIn(
    await api().signIn(started.provider, code, started.verifier, redirectUri)
  );
  clearSession();

  return started.returnTo;
};

export const signInAsDev = async () => {
  saveSignIn(await api().signInAsDev());
};

export const signOut = () => {
  clearSession();
  setUser(null);
  clearToken();
};

export const deleteAccount = async () => {
  await signedInApi().deleteMe();
  signOut();
};

export const publishToken = () => {
  const token = loadToken();

  if (!token) {
    throw new Error("Sign in to publish.");
  }

  return token;
};
