-- Taken offline by an admin; owners can't put it back online
ALTER TABLE deployment ADD COLUMN IF NOT EXISTS suspended boolean NOT NULL DEFAULT false;
