# SQLMind Design Specification

## 1. Design Philosophy & Product Goals

**SQLMind** is designed to make relational PostgreSQL analytics approachable for non-technical stakeholders while maintaining strict guardrails for database administrators and engineering teams.

The product design balances three core principles:

1. **Progressive Disclosure**: Users move through clear, gated stages—Authentication → Database Selection → Workspace Exploration—without overwhelming configuration forms upfront.
2. **Transparency & Trust**: Every AI action is inspectable. Users see the generated SQL (`SQLDisplay`), safety indicators (`✓ Safety checked`), execution guardrails (`Auto-limited`, `Timeout`, `Estimated scan`), plain-English query summaries (`Explanation`), and query audit status (`WorkspaceLibrary`).
3. **Zero-Friction Reusability**: Schema browsing, sample row previews, one-click "Ask about this table" prompts, saved questions, and query history turn ad-hoc questions into repeatable team workflows.

---

## 2. Visual Design System (`frontend/src/styles/index.css`)

### 2.1 Color Tokens

SQLMind uses a high-contrast editorial palette pairing a deep obsidian header (`--ink`) with a warm off-white canvas (`#faf9fc`), crisp white cards, and electric violet accents (`--violet`).

| CSS Variable | Hex Value | Semantic Role |
| :--- | :--- | :--- |
| `--ink` | `#17151f` | Primary text, dark hero/header background, footer brand text |
| `--muted` | `#706c7c` | Secondary copy, helper text, metadata labels |
| `--soft` | `#f5f3f8` | Subtle surface fills, disabled fields, secondary chips |
| `--surface` | `#ffffff` | Elevated card background |
| `--line` | `#e8e4ed` | Hairline borders and structural dividers |
| `--violet` | `#6f45e8` | Primary CTAs, active tabs, focus rings, brand mark |
| `--violet-dark` | `#5832cf` | Hover/active states for primary buttons |
| `--violet-soft` | `#eee9ff` | Active pills, soft badge backgrounds |
| `--mint` | `#baf6d5` | Positive highlight accents |
| `--green` | `#16844f` | Success banners, healthy connection indicators, safety badges |
| `--danger` | `#c43e56` | Destructive actions (delete), error states, unhealthy status |
| `--shadow` | `0 1px 2px rgba(29, 20, 45, 0.04), 0 14px 45px rgba(34, 22, 58, 0.07)` | Soft layered elevation for `.card` surfaces |

### 2.2 Typography

- **UI & Display Font**: `'Manrope'` (`400`, `500`, `600`, `700`, `800`) loaded via Google Fonts, falling back to `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`.
- **Monospace Font**: `'DM Mono'` (`400`, `500`) used for SQL blocks, column types (`integer`, `varchar`), schema tags, and saved SQL snippets.

### 2.3 Header & Hero Atmospheric Framing

- The `.header` band uses `--ink` (`#17151f`) with two decorative CSS pseudo-elements:
  - `::before`: Soft violet radial orb (`#8b69ef`, `opacity: 0.55`, `blur(4px)`) anchored top-right.
  - `::after`: Masked `72px × 72px` faint grid overlay (`opacity: 0.1`).
- `.container` overlaps the bottom edge of `.header` via a negative top margin, anchoring cards visually into the hero band.

---

## 3. Application State Machine & Navigation Flow

Frontend navigation is driven by explicit state gates in `frontend/src/App.js` rather than URL sub-routes:

```mermaid
stateDiagram-v2
    [*] --> CheckingSession : App mount (GET /api/auth/me)
    CheckingSession --> AuthScreen : Unauthenticated (!user)
    CheckingSession --> ConnectionHub : Authenticated (!connectionId)
    AuthScreen --> ConnectionHub : Login / Verify Email / Google OAuth

    state ConnectionHub {
        [*] --> SavedOrNew
        SavedOrNew : Saved Connections (Connect / Health / Rotate / Delete)
        SavedOrNew : Local PostgreSQL | Cloud PostgreSQL URL
    }

    ConnectionHub --> ActiveWorkspace : Connection Pool Created (connectionId)
    ActiveWorkspace --> ConnectionHub : "Switch database" or Org Change
    ActiveWorkspace --> AuthScreen : Logout

    state ActiveWorkspace {
        [*] --> QueryWorkspace
        QueryWorkspace : Ask Question -> Generate SQL -> Run -> Explain -> Follow-up
        DatabaseInfo : Schema Browser, FK Links, 5-Row Sample, Column Purposes
        Library : Saved Questions + Query History Audit Log
    }
```

---

## 4. Component Design & Responsibilities

### 4.1 Global Shell (`App.js` & `UserSettings.js`)

- **Top Navigation Bar (`.nav-shell`)**:
  - Brand mark (`S` + `SQLMind`), workspace/organization dropdown (`.org-select`), user pill, live connection `.status-pill` (amber dot when disconnected, green `.is-online` dot with label when connected), `Switch database` button, `Settings` modal trigger, `Logout` button, and `Beta` badge.
- **Hero Summary (`.hero-metrics`)**:
  - Three-cell status strip displaying `Tables ready`, active workspace role (`owner`/`admin`/`member`), and AI engine label.
- **Account Settings Modal (`UserSettings.js`)**:
  - Tabbed dialog (`Profile` | `Change Password`) mounted over `.settings-modal-overlay`. Updates user display name or rotates password via `PATCH /api/auth/profile` with client-side confirmation & 10-character minimum validation.

### 4.2 Authentication Experience (`AuthScreen.js`)

Supports three distinct sub-modes inside a split-column `.auth-shell` (value proposition copy on the left, interactive card on the right):

1. **Login (`mode === 'login'`)**: Email/password login + "Continue with Google" OAuth button. If an unverified password account logs in, the backend triggers a fresh 6-digit code and transitions the UI into `verify` mode.
2. **Signup (`mode === 'signup'`)**: Collects full name, workspace/organization name, email, and password (minimum 10 characters). Automatically provisions a personal workspace on submit.
3. **Email Verification (`mode === 'verify'`)**: Accepts the 6-digit verification code. In development mode, renders a `.dev-code-box` banner showing `devVerificationCode` directly for rapid testing.

### 4.3 Database Connection Hub (`DatabaseConnection.js`)

Designed to keep database onboarding simple while preventing credential leakage:

- **Saved Workspace Connections**: Lists saved cloud connections for the active organization with health indicator dots (`healthy`, `unhealthy`, `unknown`), last checked timestamp/message, and inline actions:
  - **Connect**: Re-establishes an active session pool from encrypted server-side credentials.
  - **Health**: Triggers a transient test connection (`POST /api/connections/saved/:id/health`) and updates persisted status.
  - **Rotate**: Expands an inline URL form (`PATCH /api/connections/saved/:id/credentials`) to verify and re-encrypt updated credentials.
  - **Delete**: Removes the saved connection from `sqlmind_app.saved_connections`.
- **New Connection Tabs (`local` vs. `cloud`)**:
  - **Local PostgreSQL**: Connects using `backend/.env` settings (`localhost:5432` summary panel).
  - **Cloud PostgreSQL**: Provides optional label, masked/toggleable password-type URL input (`Show`/`Hide`, `autoComplete="off"`), supported provider badges (`Neon`, `Supabase`, `Render`, `Railway`), and a `"Save this connection"` checkbox toggling between temporary 30-minute pool messaging and encrypted persistence messaging.

### 4.4 Query Workspace (`activeView === 'workspace'`)

Two-column `.main-grid` layout separating **Query Authoring** (left) from **Results & Insights** (right):

| Panel | Component | Design & Interaction Details |
| :--- | :--- | :--- |
| Left | `AiProviderSettings.js` | Displays active AI provider (`Grok`, `Gemini`, `Anthropic` via `REACT_APP_DEFAULT_AI_PROVIDER`) and key source indicator (`hasSavedKey` vs. server `.env`). |
| Left | `QueryInput.js` | Multi-line textarea supporting `⌘ Enter` / `Ctrl + Enter` shortcut, `Generate SQL` primary CTA, `Clear` reset, and 3 clickable starter prompts (`Engineering team`, `Salary insights`, `Team breakdown`). Syncs `draftQuestion` when jumped from Database Info or Library. |
| Left | `SQLDisplay.js` | Appears once SQL is generated. Shows `PostgreSQL` + `✓ Safety checked` toolbar, `<pre><code>` SQL block, one-click clipboard copy (`✓ Copied` feedback for 2s), and `Run query ▶` CTA. |
| Right | `ResultsTable.js` | Renders dynamic columns and formatted cells (`NULL` badge, stringified objects/booleans), row count badge, empty-result state (`No rows found`), and `.guardrail-panel` chips (`Auto-limited to 500 rows`, `Timeout 8s`, `Estimated scan X rows`, full-scan warnings). |
| Right | `Explanation.js` | Automatically triggered after query execution (`POST /api/sql/explain`); presents a concise 2–3 sentence plain-English summary under `What this means`. |
| Right | `FollowUpInsights.js` | Appears below results. Offers 4 quick-action chips (`Summarize this result`, `Make this a chart`, `Why is this high?`, `Compare with last month`) plus a freeform input to analyze the returned sample rows (`POST /api/sql/follow-up`). |
| Right | Empty / Ready / Loading States | Dedicated visual states for initial onboarding (`empty-state` with animated/styled query line illustration and trust badges), SQL generated awaiting execution (`info-state`), and in-flight spinner (`loading-state`). |

### 4.5 Database Explorer (`DatabaseInfo.js`)

Provides self-service schema discovery so users know what data exists before asking questions:

- **Database Overview Card**: Database name, PostgreSQL version, active schema (`public`), total tables, total columns, formatted DB size (`pg_size_pretty`), connected DB user, and `↻ Refresh metadata` button.
- **Two-Pane Schema Explorer (`.schema-explorer`)**:
  - **Left Sidebar (`.table-browser`)**: Real-time filter input matching table names, column names, and inferred column purposes. Displays up to 8 matching column shortcuts above the table list for rapid navigation.
  - **Right Detail Pane (`.table-detail`)**:
    - Table header with estimated live row count (`pg_stat_user_tables.n_live_tup`), `"Ask about this table"` shortcut (pre-fills `QueryInput` and switches to `workspace` tab), and `"Preview rows"` button (`GET /api/sql/tables/:tableName/sample`, up to 5 rows).
    - **Relationships Panel**: Lists foreign-key edges (`sourceTable.sourceColumn → targetTable.targetColumn`) where the selected table is either source or target.
    - **Columns List**: Displays each column's name, SQL data type, human-readable purpose (from `pg_description` comments or backend naming heuristics in `describeColumn()`), and rule badges (`Primary key`, `Unique`, `→ referenced_table.col`, `Required` / `Optional`, `Has default`).

### 4.6 Workspace Library (`WorkspaceLibrary.js`)

Two-column `.library-grid` scoped to the active organization:

- **Saved Questions**: Form to title (up to 120 chars) and save the active question + SQL pair (`POST /api/workspace/saved-questions`), plus a list of saved cards with `Ask` (re-populates question), `Use SQL` (loads SQL directly for re-execution), and `Delete` actions.
- **Query History**: Automatic audit log showing status badges (`generated`, `executed`, `failed`), timestamp, returned `rowCount`, question text, SQL snippet, and any guardrail/database `errorMessage`, with `Ask again`, `Use SQL`, and `Delete` actions.

---

## 5. Responsive Layout & Accessibility Design

### 5.1 Breakpoints (`frontend/src/styles/index.css`)

| Breakpoint | Layout Adaptations |
| :--- | :--- |
| **Desktop (`> 1050px`)** | Full 2-column `.main-grid`, 2-column `.library-grid`, `200px+` sidebar + detail `.schema-explorer`, 3-column `.hero-metrics`. |
| **Tablet (`<= 1050px`)** | Collapses `.hero`, `.main-grid`, and `.library-grid` to single-column stacks; narrows `.schema-explorer` sidebar to `200px`; wraps `.column-rules` onto a full row below column name/purpose. |
| **Mobile (`<= 680px`)** | Compresses nav `.status-pill` and `.switch-database` buttons to compact `32px` icon pills; stacks `.hero-metrics` vertically; switches `.connection-tabs`, `.examples ul`, `.follow-up form`, and `.save-current-form` to single-column; converts `.table-list` into a 2-column compact grid; makes action buttons full-width. |

### 5.2 Accessibility & Motion

- Semantic ARIA attributes across navigation (`aria-label="Main navigation"`), workspace tabs (`role="tablist"`, `role="tab"`, `aria-selected`), connection location tabs, and dismiss/close controls.
- Keyboard productivity: `⌘ Enter` / `Ctrl + Enter` submits natural language queries directly from the textarea.
- Reduced motion support via `@media (prefers-reduced-motion: reduce)` disabling animations, transitions, and smooth scrolling when requested by the OS.

---

## 6. Design & Implementation Alignment Notes

- **Workspace & Engine Copy**: `App.js` renders `"Gemini"` in the `.hero-metrics` card and footer, while the default provider configured in `frontend/.env.example` and `backend/src/utils/aiProvider.js` is `grok`. Updating the static hero/footer label dynamically from `REACT_APP_DEFAULT_AI_PROVIDER` would align the UI copy with the configured engine.
- **AI Key Management UI**: `AiProviderSettings.js` currently displays environment status only. Adding an interactive provider selector and encrypted key input backed by the existing `PUT /api/ai-settings` and `DELETE /api/ai-settings/key` endpoints would unlock full self-service BYOK (Bring Your Own Key) in the UI.
- **Query Editing**: `SQLDisplay.js` presents generated SQL as a read-only `<pre><code>` block; `WorkspaceLibrary` and `executeQuery` already support executing arbitrary validated `SELECT` SQL, making an inline SQL editor an easy future enhancement.
