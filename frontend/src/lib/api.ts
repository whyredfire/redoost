import { createApi } from "@redoost/shared";

import { loadToken } from "./session";

/** The API, which the dashboard shares an origin with. */
export const api = (token?: string | null) =>
  createApi({ server: "", token: token ?? undefined });

/** The API as the signed-in user, for something they asked to do. */
export const signedInApi = () => {
  const token = loadToken();

  if (!token) {
    throw new Error("Sign in again to do this.");
  }

  return api(token);
};
