import { formatBytes } from "@redoost/shared";
import type { Limits } from "@redoost/shared";

export const siteLimits = (limits: Limits) => {
  const file = formatBytes(limits.max_file_size);
  const site = formatBytes(limits.max_deployment_size);
  const count = limits.max_deployment_files.toLocaleString("en");

  return `You can upload up to ${file} per file and ${site} per site, with up to ${count} files. Your browser checks the limits before uploading.`;
};
