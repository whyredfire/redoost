-- The schema as sqlx code would have it from the start: snake_case enum names, user IDs
-- as uuid, text rather than unbounded varchar, scopes as an enum array, and
-- Postgres's own constraint and index names.

ALTER TYPE deploymentstate RENAME TO deployment_state;
ALTER TYPE tokensource RENAME TO token_source;

-- Token scopes, from a JSON list to an array of the enum
CREATE TYPE token_scope AS ENUM ('read', 'publish', 'manage');
ALTER TABLE api_token ADD COLUMN scope_list token_scope[];
UPDATE api_token SET scope_list = ARRAY(SELECT jsonb_array_elements_text(scopes))::token_scope[];
ALTER TABLE api_token DROP COLUMN scopes;
ALTER TABLE api_token RENAME COLUMN scope_list TO scopes;
ALTER TABLE api_token ALTER COLUMN scopes SET NOT NULL;

-- User IDs, written as 32 hex digits so far, become uuid, as do the columns pointing at them
ALTER TABLE api_token DROP CONSTRAINT api_token_user_id_fkey;
ALTER TABLE cli_login DROP CONSTRAINT cli_login_user_id_fkey;
ALTER TABLE discarded_folder DROP CONSTRAINT discarded_folder_owner_id_fkey;
ALTER TABLE deployment DROP CONSTRAINT fk_deployment_owner_id_users;
ALTER TABLE slug_offer DROP CONSTRAINT slug_offer_user_id_fkey;
ALTER TABLE version DROP CONSTRAINT version_slug_fkey;

ALTER TABLE users ALTER COLUMN id TYPE uuid USING id::uuid;
ALTER TABLE api_token ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
ALTER TABLE cli_login ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
ALTER TABLE deployment ALTER COLUMN owner_id TYPE uuid USING owner_id::uuid;
ALTER TABLE discarded_folder ALTER COLUMN owner_id TYPE uuid USING owner_id::uuid;
ALTER TABLE slug_offer ALTER COLUMN user_id TYPE uuid USING user_id::uuid;

ALTER TABLE api_token
    ALTER COLUMN id TYPE text,
    ALTER COLUMN name TYPE text,
    ALTER COLUMN secret_hash TYPE text;
ALTER TABLE cli_login
    ALTER COLUMN id TYPE text,
    ALTER COLUMN secret_hash TYPE text;
ALTER TABLE deployment
    ALTER COLUMN slug TYPE text,
    ALTER COLUMN description TYPE text,
    ALTER COLUMN folder TYPE text,
    ALTER COLUMN pending_folder TYPE text,
    ALTER COLUMN pending_digest TYPE text;
ALTER TABLE discarded_folder ALTER COLUMN folder TYPE text;
ALTER TABLE slug_offer ALTER COLUMN slug TYPE text;
ALTER TABLE users
    ALTER COLUMN email TYPE text,
    ALTER COLUMN name TYPE text,
    ALTER COLUMN subject TYPE text,
    ALTER COLUMN picture TYPE text;
ALTER TABLE version
    ALTER COLUMN folder TYPE text,
    ALTER COLUMN slug TYPE text,
    ALTER COLUMN description TYPE text;

ALTER TABLE api_token
    ADD CONSTRAINT api_token_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE cli_login
    ADD CONSTRAINT cli_login_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE discarded_folder
    ADD CONSTRAINT discarded_folder_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE deployment
    ADD CONSTRAINT deployment_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES users (id);
ALTER TABLE slug_offer
    ADD CONSTRAINT slug_offer_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE version
    ADD CONSTRAINT version_slug_fkey FOREIGN KEY (slug) REFERENCES deployment (slug) ON DELETE CASCADE;

ALTER INDEX ix_api_token_user_id RENAME TO api_token_user_id_idx;
ALTER INDEX ix_cli_login_expires_at RENAME TO cli_login_expires_at_idx;
ALTER INDEX ix_deployment_owner_id RENAME TO deployment_owner_id_idx;
ALTER INDEX ix_deployment_state_locked_until RENAME TO deployment_state_locked_until_idx;
ALTER INDEX ix_discarded_folder_delete_after RENAME TO discarded_folder_delete_after_idx;
ALTER INDEX ix_discarded_folder_owner_id RENAME TO discarded_folder_owner_id_idx;
ALTER INDEX ix_slug_offer_expires_at RENAME TO slug_offer_expires_at_idx;
ALTER INDEX ix_version_slug RENAME TO version_slug_idx;

-- Postgres 18 names NOT NULL constraints, and this one kept the column's old name
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_constraint WHERE conname = 'deployment_expires_at_not_null') THEN
        ALTER TABLE deployment RENAME CONSTRAINT deployment_expires_at_not_null TO deployment_locked_until_not_null;
    END IF;
END
$$;
