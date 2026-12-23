ALTER TYPE provider ADD VALUE 'github';

-- Every account at a provider a user signs in with; users.provider and
-- users.subject hold the one they used last
CREATE TABLE identity (
    provider provider NOT NULL,
    subject text NOT NULL,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (provider, subject),
    UNIQUE (user_id, provider)
);
INSERT INTO identity (provider, subject, user_id) SELECT provider, subject, id FROM users;
