const { Pool } = require('pg');

const appPool = new Pool(
  process.env.APP_DATABASE_URL
    ? {
        connectionString: process.env.APP_DATABASE_URL,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined,
        max: 10,
        application_name: 'sqlmind-control-plane'
      }
    : {
        host: process.env.DATABASE_HOST || 'localhost',
        port: Number(process.env.DATABASE_PORT || 5432),
        database: process.env.DATABASE_NAME || 'sqlmind_db',
        user: process.env.DATABASE_USER || 'postgres',
        password: process.env.DATABASE_PASSWORD,
        max: 10,
        application_name: 'sqlmind-control-plane'
      }
);

async function initializeAppDatabase() {
  await appPool.query(`
    CREATE SCHEMA IF NOT EXISTS sqlmind_app;

    CREATE TABLE IF NOT EXISTS sqlmind_app.users (
      id UUID PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(320) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified BOOLEAN NOT NULL DEFAULT TRUE,
      auth_provider VARCHAR(30) NOT NULL DEFAULT 'password',
      google_sub VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE sqlmind_app.users
      ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE sqlmind_app.users
      ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) NOT NULL DEFAULT 'password';
    ALTER TABLE sqlmind_app.users
      ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255);

    CREATE TABLE IF NOT EXISTS sqlmind_app.organizations (
      id UUID PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      slug VARCHAR(140) NOT NULL UNIQUE,
      created_by UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.organization_members (
      organization_id UUID NOT NULL REFERENCES sqlmind_app.organizations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (organization_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.email_verification_codes (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      code_hash CHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.ai_provider_settings (
      user_id UUID PRIMARY KEY REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      selected_provider VARCHAR(30) NOT NULL DEFAULT 'grok'
        CHECK (selected_provider IN ('grok', 'gemini', 'anthropic')),
      encrypted_api_key TEXT,
      encryption_iv VARCHAR(64),
      encryption_tag VARCHAR(64),
      key_provider VARCHAR(30)
        CHECK (key_provider IN ('grok', 'gemini', 'anthropic')),
      remember_key BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.saved_connections (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL REFERENCES sqlmind_app.organizations(id) ON DELETE CASCADE,
      created_by UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE RESTRICT,
      label VARCHAR(80) NOT NULL,
      provider VARCHAR(30) NOT NULL DEFAULT 'postgresql',
      encrypted_url TEXT NOT NULL,
      encryption_iv VARCHAR(64) NOT NULL,
      encryption_tag VARCHAR(64) NOT NULL,
      health_status VARCHAR(20) NOT NULL DEFAULT 'unknown',
      health_message VARCHAR(240),
      health_checked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.query_history (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL REFERENCES sqlmind_app.organizations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      connection_label VARCHAR(120),
      connection_mode VARCHAR(20),
      question TEXT NOT NULL,
      generated_sql TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'generated'
        CHECK (status IN ('generated', 'executed', 'failed')),
      row_count INTEGER,
      error_message TEXT,
      executed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sqlmind_app.saved_questions (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL REFERENCES sqlmind_app.organizations(id) ON DELETE CASCADE,
      created_by UUID NOT NULL REFERENCES sqlmind_app.users(id) ON DELETE CASCADE,
      title VARCHAR(120) NOT NULL,
      question TEXT NOT NULL,
      sql TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS sessions_user_id_idx
      ON sqlmind_app.sessions(user_id);
    CREATE INDEX IF NOT EXISTS sessions_expires_at_idx
      ON sqlmind_app.sessions(expires_at);
    CREATE INDEX IF NOT EXISTS email_verification_user_idx
      ON sqlmind_app.email_verification_codes(user_id, expires_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique_idx
      ON sqlmind_app.users(google_sub)
      WHERE google_sub IS NOT NULL;
    CREATE INDEX IF NOT EXISTS saved_connections_org_idx
      ON sqlmind_app.saved_connections(organization_id);
    CREATE INDEX IF NOT EXISTS query_history_org_created_idx
      ON sqlmind_app.query_history(organization_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS saved_questions_org_updated_idx
      ON sqlmind_app.saved_questions(organization_id, updated_at DESC);

    DELETE FROM sqlmind_app.sessions WHERE expires_at <= NOW();
  `);
}

appPool.on('error', (error) => {
  console.error('Application database pool error:', error.message);
});

module.exports = { appPool, initializeAppDatabase };
