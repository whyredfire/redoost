import { siteUrl as originUrl } from "@redoost/shared";

import { sitesOrigin } from "./config";

export const siteUrl = (slug: string) => originUrl(sitesOrigin() ?? null, slug);

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

export const formatTime = (date: string) =>
  new Date(date).toLocaleTimeString(undefined, { timeStyle: "short" });

/** When a site goes offline. Midnight reads as the day before, which is the last one it's online. */
export const formatExpiry = (expiresAt: string) => {
  const end = new Date(expiresAt);

  if (end.getHours() === 0 && end.getMinutes() === 0) {
    const lastDay = new Date(end.getTime() - 1).toISOString();

    return `online through ${formatDate(lastDay)}`;
  }

  return `goes offline ${formatDate(expiresAt)} at ${formatTime(expiresAt)}`;
};
