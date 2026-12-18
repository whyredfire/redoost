-- Bytes a user's sites may use, set by admins; null for REDOOST_MAX_ACCOUNT_SIZE
ALTER TABLE users ADD COLUMN IF NOT EXISTS storage_limit bigint;
