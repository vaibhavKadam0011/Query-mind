# SQLMind System Architecture

## 1. Executive Summary

**SQLMind** is a multi-tenant, full-stack Natural Language to PostgreSQL (NL2SQL) analytics platform. It translates plain-English analytical questions into read-only PostgreSQL `SELECT` queries using pluggable LLM providers (Grok, Google Gemini, or Anthropic), validates and cost-analyzes the generated SQL against the target database before execution, runs queries inside timeout-bounded transactions, and provides plain-English explanations alongside conversational follow-up insights.

At its core, SQLMind separates its persistence and runtime responsibilities into two planes:

1. **Control Plane (`sqlmind_app` schema)**: Stores user identities, sessions, email verification codes, workspaces (organizations), role-based memberships, encrypted cloud database credentials, encrypted user AI keys, query audit history, and saved questions.
2. **Data Plane (Dynamic Target PostgreSQL Pools)**: Manages ephemeral, per-session `pg.Pool` instances targeting either the configured local PostgreSQL database or user-supplied managed cloud PostgreSQL databases (e.g., Neon, Supabase, Render, Railway).

---

## 2. High-Level System Context

```mermaid
flowchart LR
    User["User Browser\n(React 18 SPA)"] -->|HTTP + HttpOnly Cookie\n+ Workspace/Connection Headers| API["Express.js Backend\n(Node.js 18)"]
    API -->|Control Plane Queries\n(appPool)| AppDB[("PostgreSQL Control Plane\nSchema: sqlmind_app")]
    API -->|Dynamic Target Pools\n(connections Map)| TargetDB[("Target PostgreSQL DBs\nLocal or Cloud SSL")]
    API -->|HTTPS REST\nNL2SQL / Explain / Follow-up| LLM["AI Providers\nGrok · Gemini · Anthropic"]
    API -->|OAuth 2.0 Code Flow| Google["Google OAuth &\nOIDC UserInfo"]
```

---

## 3. Repository & Module Layout

| Layer | Path | Responsibility |
| :--- | :--- | :--- |
| **Root / Infra** | `docker-compose.yml` | Orchestrates `postgres` (`postgres:15-alpine`), `backend`, and `frontend` containers |
| **Sample DB** | `database/schema.sql` | Initializes `sqlmind_db` with `employees`, `departments`, `projects`, sample rows, and indexes |
| **Backend Entry** | `backend/src/server.js` | Express app setup, CORS, 20 KB JSON limit, route mounting, `initializeAppDatabase()` boot |
| **DB Config** | `backend/src/config/appDatabase.js` | Control-plane `appPool` and idempotent DDL bootstrapping for `sqlmind_app` |
| **Pool Manager** | `backend/src/config/database.js` | In-memory `connections` `Map` (max 50 pools, 30-min inactivity TTL, 5-min GC) |
| **Middleware** | `backend/src/middleware/authentication.js` | Cookie session lookup and `req.user` hydration |
| | `backend/src/middleware/databaseConnection.js` | Resolves `x-connection-id` scoped by `userId` and `x-organization-id` |
| | `backend/src/utils/organizations.js` | `requireMembership` verifies user belongs to target workspace |
| **Controllers** | `backend/src/controllers/` | `auth`, `organization`, `connection`, `aiSettings`, `sql`, `workspace` |
| **Utilities** | `backend/src/utils/` | `aiProvider`, `gemini` (prompt builders), `security`, `networkSecurity`, `credentialVault`, `auth`, `emailVerification`, `googleOAuth`, `asyncHandler` |
| **Frontend** | `frontend/src/App.js` | SPA state machine, `apiFetch` client, workspace tab routing |
| | `frontend/src/components/` | `AuthScreen`, `DatabaseConnection`, `QueryInput`, `SQLDisplay`, `ResultsTable`, `Explanation`, `FollowUpInsights`, `DatabaseInfo`, `WorkspaceLibrary`, `AiProviderSettings`, `UserSettings` |
| **Reverse Proxy** | `frontend/nginx.conf` | Serves static React bundle on port 80 and proxies `/api` to `http://backend:5000/api` |

---

## 4. Dual-Plane Data Architecture

### 4.1 Control Plane (`sqlmind_app` Schema)

Bootstrapped automatically on startup by `initializeAppDatabase()` in `backend/src/config/appDatabase.js`. It connects via `APP_DATABASE_URL` (with `ssl: { rejectUnauthorized: true }` in production) or falls back to `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, and `DATABASE_PASSWORD`.

```mermaid
erDiagram
    users ||--o{ organization_members : belongs_to
    organizations ||--o{ organization_members : has
    users ||--o{ sessions : owns
    users ||--o{ email_verification_codes : verifies
    users ||--o| ai_provider_settings : configures
    organizations ||--o{ saved_connections : owns
    users ||--o{ saved_connections : creates
    organizations ||--o{ query_history : scopes
    users ||--o{ query_history : executes
    organizations ||--o{ saved_questions : scopes
    users ||--o{ saved_questions : authors

    users {
        uuid id PK
        varchar name
        varchar email UK
        text password_hash
        boolean email_verified
        varchar auth_provider
        varchar google_sub UK
    }
    organizations {
        uuid id PK
        varchar name
        varchar slug UK
        uuid created_by FK
    }
    organization_members {
        uuid organization_id PK,FK
        uuid user_id PK,FK
        varchar role "owner | admin | member"
    }
    sessions {
        char64 token_hash PK
        uuid user_id FK
        timestamptz expires_at
    }
    saved_connections {
        uuid id PK
        uuid organization_id FK
        uuid created_by FK
        varchar label
        text encrypted_url
        varchar encryption_iv
        varchar encryption_tag
        varchar health_status
    }
    ai_provider_settings {
        uuid user_id PK,FK
        varchar selected_provider "grok | gemini | anthropic"
        text encrypted_api_key
        varchar key_provider
        boolean remember_key
    }
    query_history {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        text question
        text generated_sql
        varchar status "generated | executed | failed"
        integer row_count
        text error_message
    }
    saved_questions {
        uuid id PK
        uuid organization_id FK
        uuid created_by FK
        varchar title
        text question
        text sql
    }
```

### 4.2 Data Plane (Dynamic Connection Pool Registry)

Managed in-memory inside `backend/src/config/database.js`:

- **Storage**: `Map<connectionId, ConnectionRecord>` storing `{ pool, label, mode, userId, organizationId, savedConnectionId, createdAt, lastUsedAt }`.
- **Capacity & Pool Sizing**: Up to `MAX_CONNECTIONS = 50` concurrent pools across the backend instance; each `pg.Pool` is capped at `max: 5` connections with `connectionTimeoutMillis: 10000` and `idleTimeoutMillis: 30000`.
- **Isolation**: `getConnection(connectionId, userId, organizationId)` enforces strict tenant isolation—the caller's authenticated `userId` and active `organizationId` must both match the pool owner.
- **Expiration**: Pools expire after `CONNECTION_TTL_MS = 30 * 60 * 1000` (30 minutes of inactivity). Both lazy eviction on access and a 5-minute background sweep (`cleanupTimer.unref()`) close idle pools via `pool.end()`.
- **Cloud Transport Security**: Cloud connections enforce `enableChannelBinding: true` and default `sslmode=verify-full` unless explicitly provided in the URL.

---

## 5. Request Lifecycle & Middleware Pipeline

Every protected API request flows through a layered middleware pipeline configured in `backend/src/server.js` and the route modules:

```mermaid
flowchart TD
    Req["Incoming HTTP Request"] --> CORS["CORS + bodyParser.json (20kb limit)"]
    CORS --> AuthRoute{"Route Group"}
    AuthRoute -->|"/api/auth/*"| AuthCtrl["Auth Controller\n(Public + Protected profile/me)"]
    AuthRoute -->|"/api/organizations\n/api/ai-settings"| ReqAuth["requireAuthentication\n(sqlmind_session cookie -> req.user)"]
    AuthRoute -->|"/api/connections\n/api/workspace"| ReqAuthMem["requireAuthentication\n+ requireMembership\n(X-Organization-ID -> req.membership)"]
    AuthRoute -->|"/api/sql/*"| ReqDB["requireAuthentication\n+ requireMembership\n+ requireDatabaseConnection\n(X-Connection-ID -> req.db)"]
```

### Header Contract
- **Cookies**: `sqlmind_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`, `Secure` in production) carries the opaque 32-byte `base64url` session token.
- **`X-Organization-ID`**: Selects the active workspace/tenant for membership, saved connections, workspace library, and database pool authorization.
- **`X-Connection-ID`**: Identifies the active target PostgreSQL pool in `connections`.
- **`X-AI-Provider` & `X-AI-API-Key`**: Optional per-request overrides for AI provider selection (`grok`, `gemini`, `anthropic`) and ephemeral API keys.

---

## 6. Core Runtime Workflows

### 6.1 Authentication & Workspace Provisioning

1. **Password Registration (`POST /api/auth/register`)**:
   - Validates `name` (2–120 chars), `email`, and `password` (10–200 chars).
   - Inside a database transaction (`BEGIN` / `COMMIT`), inserts the user (`email_verified = FALSE`, `auth_provider = 'password'`), creates a default workspace (`"<name>'s Workspace"` with unique slug), and assigns the user the `'owner'` role in `organization_members`.
   - Generates a 6-digit numeric verification code (`crypto.randomInt(100000, 1000000)`), stores its SHA-256 hash in `email_verification_codes` (10-minute TTL), and logs the code in dev mode (`EMAIL_DELIVERY_MODE=console`).
2. **Verification & Session Creation (`POST /api/auth/verify-email`, `POST /api/auth/login`)**:
   - Password verification uses `crypto.scrypt` (16-byte salt, 64-byte key) and constant-time `crypto.timingSafeEqual`.
   - On success, issues a 32-byte random token, stores `SHA-256(token)` in `sqlmind_app.sessions` (7-day expiry), and sets the `sqlmind_session` `HttpOnly` cookie.
3. **Google OAuth 2.0 (`GET /api/auth/google/url`, `GET /api/auth/google/callback`)**:
   - Redirects user to Google (`openid email profile`), exchanges `code` at `oauth2.googleapis.com/token`, fetches profile from `openidconnect.googleapis.com/v1/userinfo`, upserts user + default workspace if new, sets `email_verified = TRUE`, creates session cookie, and redirects to `${FRONTEND_URL}/?google_login=success`.

### 6.2 NL2SQL Conversion, Guardrails & Execution Sequence

```mermaid
sequenceDiagram
    actor U as User
    participant FE as React Frontend
    participant API as sql.controller.js
    participant AI as aiProvider / gemini.js
    participant AppDB as sqlmind_app DB
    participant TargetDB as Target PostgreSQL

    U->>FE: Enter natural language question
    FE->>API: POST /api/sql/convert
    API->>TargetDB: Query information_schema.columns (public)
    TargetDB-->>API: Tables & column types
    API->>AI: resolveAiConfig() + generateSQL(question, schema)
    AI-->>API: Candidate SQL string
    API->>API: validateSQLSecurity(sql)
    alt Fails security check
        API->>AppDB: INSERT query_history (status='failed')
        API-->>FE: 403 Forbidden (reason)
    else Passes security check
        API->>AppDB: INSERT query_history (status='generated')
        API-->>FE: 200 OK { sql, historyId }
    end

    U->>FE: Click "Run query"
    FE->>API: POST /api/sql/execute { sql, historyId }
    API->>API: validateSQLSecurity(sql)
    API->>API: applyAutoLimit(sql) -> LIMIT 500
    API->>TargetDB: EXPLAIN (FORMAT JSON) <limited_sql>
    TargetDB-->>API: Query Plan (Plan Rows, Seq Scan)
    alt Plan > 100,000 rows & no WHERE
        API->>AppDB: UPDATE query_history (status='failed')
        API-->>FE: 422 Unprocessable Entity + guardrails
    else Plan within guardrails
        API->>TargetDB: BEGIN; SET LOCAL statement_timeout = 8000; <sql>; COMMIT;
        TargetDB-->>API: Rows + field metadata
        API->>AppDB: UPDATE query_history (status='executed', row_count)
        API-->>FE: 200 OK { data, rowCount, columns, executedSQL, guardrails }
    end
```

### 6.3 Multi-Provider AI Resolution

`resolveAiConfig(req)` in `backend/src/utils/aiProvider.js` resolves credentials in a strict precedence order:

1. **Temporary Request Override**: `x-ai-api-key` header (paired with `x-ai-provider`, defaulting to `'grok'`).
2. **Encrypted User Setting**: `sqlmind_app.ai_provider_settings` row for `req.user.id` when `key_provider` matches the active provider, decrypted in-memory via `decryptSecret`.
3. **Server Environment Variable**: `GROK_API_KEY` / `XAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`.

| Provider | Default Model | Endpoint | Notes |
| :--- | :--- | :--- | :--- |
| **Grok** (default) | `grok-3-mini` (`GROK_MODEL`) | `https://api.x.ai/v1/chat/completions` | `temperature: 0.1` |
| **Gemini** | `gemini-2.5-flash` (`GEMINI_MODEL`) | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | Direct REST `fetch` call |
| **Anthropic** | `claude-3-5-haiku-latest` (`ANTHROPIC_MODEL`) | `https://api.anthropic.com/v1/messages` | `max_tokens: 1200`, `anthropic-version: 2023-06-01` |

*(Note: `@google/genai` is declared in `backend/package.json`, while runtime AI requests are executed uniformly via Node's built-in `fetch` in `aiProvider.js`.)*

---

## 7. Security Architecture & Guardrails

### 7.1 SQL Injection & Read-Only Enforcement (`backend/src/utils/security.js`)

All generated and user-submitted SQL passes `validateSQLSecurity(query)` on both `/convert` and `/execute`:
- Must begin with `SELECT` (case-insensitive, trimmed).
- Rejects inline or block SQL comments (`--`, `/*`).
- Rejects stacked/multi-statement queries (any `;` outside trailing whitespace).
- Rejects 16 mutating/procedural keywords (`DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `TRUNCATE`, `GRANT`, `REVOKE`, `CREATE`, `COPY`, `CALL`, `DO`, `EXECUTE`, `LOCK`, `MERGE`, `INTO`) via word-boundary regex.
- Blocks explicit access to the internal `sqlmind_app` schema (`\bsqlmind_app\s*\.`).
- Table preview (`GET /api/sql/tables/:tableName/sample`) validates identifiers with `^[a-zA-Z_][a-zA-Z0-9_]*$`, verifies existence in `information_schema.tables` (`public` base tables only), and double-quote escapes identifiers before running `LIMIT 5`.

### 7.2 Execution Guardrails (`backend/src/controllers/sql.controller.js`)

- **Auto-Limit**: Appends `LIMIT ${MAX_QUERY_ROWS}` (default `500`) whenever the query omits a `LIMIT` clause.
- **Pre-Flight Cost Analysis**: Runs `EXPLAIN (FORMAT JSON)` to inspect estimated `Plan Rows` and `Seq Scan` nodes. Warns on sequential scans exceeding 1,000 rows or lacking a `WHERE` clause.
- **Expensive Query Blocking**: Aborts with HTTP `422` if `estimatedRows > EXPENSIVE_QUERY_ROW_LIMIT` (default `100,000`) and the query has no `WHERE` clause.
- **Statement Timeout**: Wraps execution in a transaction with `SET LOCAL statement_timeout = ${Math.max(1000, QUERY_TIMEOUT_MS)}` (default `8000` ms).

### 7.3 Credential Vault & SSRF Protection

- **AES-256-GCM Encryption (`credentialVault.js`)**: Both saved cloud PostgreSQL URLs and saved AI provider keys are encrypted with a 256-bit key, unique 12-byte IV, and 16-byte authentication tag. In production, `CREDENTIAL_ENCRYPTION_KEY` is mandatory (hashed via SHA-256 to 32 bytes); in development, a 32-byte `.credential-key` file (`0o600`) is auto-generated if absent. Plaintext secrets are never returned in API responses.
- **Cloud URL SSRF Validation (`networkSecurity.js`)**: `validateCloudDatabaseUrl()` enforces `postgres:`/`postgresql:` protocols, requires host/database/username/password, blocks `localhost` and `.local` hosts, restricts ports to `ALLOWED_DATABASE_PORTS` (`5432,6543`), resolves DNS (`dns.lookup(..., { all: true, verbatim: true })`), and rejects RFC 1918, loopback, link-local (`169.254.0.0/16`), multicast IPv4, and IPv6 ULA/link-local/loopback addresses.

---

## 8. Deployment & Runtime Topology

### Docker Compose Topology (`docker-compose.yml`)

```mermaid
flowchart TB
    Browser["Client Browser\n:3000"] -->|"Static Bundle"| FE["sqlmind-frontend\n(nginx:alpine :80 -> :3000)"]
    Browser -->|"API Requests\n(REACT_APP_API_URL=localhost:5001/api)"| BE["sqlmind-backend\n(node:18-alpine :5000 -> :5001)"]
    FE -->|"/api proxy (when relative URL used)"| BE
    BE -->|"TCP 5432"| PG["sqlmind-db\n(postgres:15-alpine :5432)"]
    PG --- Vol[("postgres_data\nDocker Volume")]
```

| Environment Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5000` (`5001` in local `.env`) | Express HTTP listen port |
| `APP_DATABASE_URL` | *(falls back to `DATABASE_*`)* | Separate control-plane PostgreSQL DSN for production |
| `CREDENTIAL_ENCRYPTION_KEY` | *(required in prod)* | Secret passphrase for AES-256-GCM vault |
| `CORS_ORIGIN` / `FRONTEND_URL` | `http://localhost:3000` | Allowed CORS origin & Google OAuth redirect target |
| `ALLOWED_DATABASE_PORTS` | `5432,6543` | Permitted ports for cloud PostgreSQL URLs |
| `MAX_QUERY_ROWS` | `500` | Default auto-injected `LIMIT` |
| `QUERY_TIMEOUT_MS` | `8000` | PostgreSQL `SET LOCAL statement_timeout` |
| `EXPENSIVE_QUERY_ROW_LIMIT` | `100000` | Max estimated scan rows allowed without a `WHERE` clause |
| `DEFAULT_AI_PROVIDER` | `grok` | Fallback AI provider (`grok`, `gemini`, `anthropic`) |
| `EMAIL_DELIVERY_MODE` | `console` | Logs 6-digit verification codes in development |

---

## 9. Known Architectural Observations & Extension Points

1. **Email Delivery Hook**: `backend/src/utils/emailVerification.js` intentionally throws in production unless `EMAIL_DELIVERY_MODE=console` or an SMTP/API provider (Resend, SendGrid, SES) is wired into `sendVerificationEmail()`.
2. **In-Memory Pool Registry**: `connections` in `backend/src/config/database.js` resides in Node.js process memory. Horizontal scaling across multiple backend replicas would require sticky sessions (affinity on `X-Connection-ID`) or externalizing connection metadata to rehydrate pools on demand.
3. **Frontend AI Key UI vs. Backend Capability**: The backend exposes full per-user AI provider selection and encrypted key storage (`PUT /api/ai-settings`, `DELETE /api/ai-settings/key`), whereas `AiProviderSettings.js` currently renders a read-only server configuration status card and sends `X-AI-Provider` from `REACT_APP_DEFAULT_AI_PROVIDER`.
4. **Nginx Proxy vs. Build-Time API URL**: `frontend/nginx.conf` configures a `/api` reverse proxy to `http://backend:5000/api`, while `docker-compose.yml` builds the React app with `REACT_APP_API_URL=http://localhost:5001/api` (direct browser-to-backend calls). Setting `REACT_APP_API_URL=/api` activates single-origin proxying through Nginx.
