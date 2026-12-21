import { createApi } from "@redoost/shared";
import type { Limits } from "@redoost/shared";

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

let limits: Promise<Limits> | null = null;

const readLimits = async () => {
  try {
    return await api().readLimits();
  } catch (error) {
    // WARNING: forget a failed read, or every later caller gets the same failure
    limits = null;
    throw error;
  }
};

/** The server's limits, read once and shared, as they only change on a restart. */
export const loadLimits = () => {
  limits ??= readLimits();

  return limits;
};
