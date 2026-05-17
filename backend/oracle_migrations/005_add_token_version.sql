-- Migration: Add TOKEN_VERSION column to USERS table
-- Purpose: Implement single-device login (prevent multiple concurrent sessions)

-- Add TOKEN_VERSION column to USERS table if it doesn't exist
ALTER TABLE USERS ADD (
    TOKEN_VERSION NUMBER(10, 0) DEFAULT 0
);

-- Set default value for existing users
UPDATE USERS SET TOKEN_VERSION = 0 WHERE TOKEN_VERSION IS NULL;

-- Make sure the column is NOT NULL after updating existing records
ALTER TABLE USERS MODIFY (TOKEN_VERSION NOT NULL);

-- Add comment for documentation
COMMENT ON COLUMN USERS.TOKEN_VERSION IS 'Token version for single-device login control. Incremented on each login to invalidate old tokens.';