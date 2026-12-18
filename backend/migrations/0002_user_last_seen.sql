-- When each user last signed in or made a request, for the admin dashboard
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamp with time zone;

-- API tokens already record their last use, which is the best guess so far
UPDATE users SET last_seen_at = (
    SELECT max(last_used_at) FROM api_token WHERE api_token.user_id = users.id
);
