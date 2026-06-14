-- PostgreSQL initialization script
-- Runs once when the container is first created

-- Ensure the devpulse user has full access
GRANT ALL PRIVILEGES ON DATABASE devpulse TO devpulse;

-- Enable pg_stat_statements for query performance monitoring
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
