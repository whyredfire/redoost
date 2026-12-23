export interface ManifestFile {
  path: string;
  size: number;
  sha256: string;
  gzip: boolean;
  original_sha256: string;
}

export interface Deployment {
  slug: string;
  state: "uploading" | "ready";
  file_count: number;
  total_size: number;
  storage_size: number;
  version_count: number;
  spa: boolean;
  enabled: boolean;
  /** Taken offline by an admin */
  suspended: boolean;
  description: string;
  created_at: string;
  expires_at: string | null;
  /** Whether visitors need a password; missing from older servers */
  protected?: boolean;
  locked_until: string;
}

export type DeploymentUploads = Deployment & {
  upload_url: string;
  uploads: { path: string; fields: Record<string, string> }[];
};

/** What creating, updating or completing a site sends; left out, a field keeps its value. */
export interface SiteManifest {
  files: ManifestFile[];
  slug?: string;
  description?: string;
  version_description?: string;
  expires_at?: string | null;
  /** What visitors have to enter; only for a new site */
  password?: string;
}

export interface DeploymentChange {
  enabled?: boolean;
  description?: string;
  expires_at?: string | null;
  /** What visitors have to enter, or null for nothing */
  password?: string | null;
}

export interface StoredFile {
  path: string;
  sha256: string | null;
  original_sha256: string | null;
}

export interface Version {
  id: string;
  created_at: string;
  file_count: number;
  size: number;
  description: string;
  current: boolean;
}

export interface Limits {
  max_file_size: number;
  max_deployment_size: number;
  max_deployment_files: number;
}

export interface Usage {
  used: number;
  limit: number;
}

export const scopes = ["read", "publish", "manage"] as const;

export type Scope = (typeof scopes)[number];

export interface ApiToken {
  id: string;
  name: string;
  source: "cli" | "manual";
  scopes: Scope[];
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

export type CreatedToken = ApiToken & { token: string };

export interface TokenRequest {
  name: string;
  scopes: Scope[];
  expires_at: string | null;
}

export type Provider = "google" | "github";

export interface ProviderConfig {
  provider: Provider;
  authorization_endpoint: string;
  client_id: string;
  scope: string;
}

export interface AuthConfig {
  oidc: ProviderConfig | null;
  /** Missing from servers older than GitHub sign-in */
  github?: ProviderConfig | null;
  dev: boolean;
}

export interface User {
  id: string;
  provider: Provider;
  email: string | null;
  name: string | null;
  picture: string | null;
  /** Whether the user can open the admin dashboard */
  admin: boolean;
}

export type AdminUser = User & {
  created_at: string;
  /** Listed in REDOOST_ADMIN_EMAILS, so they can't be deleted from the dashboard */
  admin: boolean;
  last_seen_at: string | null;
  /** Bytes their sites may use */
  limit: number;
  /** The limit an admin set, or null for the server's */
  storage_limit: number | null;
  used: number;
  sites: Deployment[];
};

export interface AdminStats {
  users: number;
  active_users: number;
  sites: number;
  sites_online: number;
  storage_used: number;
}

export interface AdminOverview {
  limit: number;
  /** Users matching the search, across every page */
  total: number;
  page_size: number;
  users: AdminUser[];
}

export interface SignedIn {
  token: string;
  user: User;
}

export interface CliLogin {
  id: string;
  secret: string;
  expires_at: string;
}

export interface ServerVersion {
  version: string;
}

/** What the dashboard serves at /config.json. */
export interface DashboardConfig {
  sitesOrigin: string | null;
}

export const expired = (site: Deployment) =>
  site.expires_at !== null && Date.parse(site.expires_at) <= Date.now();

export const online = (site: Deployment) =>
  site.enabled && !site.suspended && !expired(site);
