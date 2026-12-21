import { siteUrl as originUrl } from "@redoost/shared";

import { sitesOrigin } from "./config";

export const siteUrl = (slug: string) => originUrl(sitesOrigin(), slug);

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

export const formatTime = (date: string) =>
  new Date(date).toLocaleTimeString(undefined, { timeStyle: "short" });
