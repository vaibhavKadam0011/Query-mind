# SQLMind - AI-Powered SQL Assistant

A full-stack web application that converts natural language questions into SQL queries using Google's Gemini API.

## 🌟 Features

- **Natural Language to SQL**: Ask questions in plain English, get SQL queries
- **Connect Your Database**: Choose local PostgreSQL or a managed cloud PostgreSQL URL from the UI
- **Accounts & Workspaces**: Signup/login, organizations, and per-workspace database ownership
- **Google Login + Email Verification**: Google OAuth login plus 6-digit verification codes for password signup
- **AI Provider Choice**: Choose Grok, Gemini, or Anthropic; use temporary keys or encrypted remembered keys
- **Saved Connections**: Save cloud PostgreSQL connections with encrypted credentials, health checks, and rotation
- **Query History**: Automatically stores generated/executed queries, row counts, failures, and connection context
- **Saved Questions**: Save reusable questions/SQL snippets as lightweight workspace dashboards
- **Better Database Explorer**: Search tables/columns, inspect relationships, preview sample rows, and ask about a table
- **Query Guardrails**: Auto LIMIT, timeout, full-scan warnings, and expensive query blocking
- **AI Follow-up Mode**: Ask questions about returned results, request summaries, chart guidance, or anomaly explanations
- **SQL Execution**: Run generated queries safely on PostgreSQL
- **AI Explanations**: Get human-readable explanations of queries
- **Security First**: Only SELECT queries allowed, automatic validation
- **Clean UI**: Modern, responsive interface
- **Copy SQL**: Easy SQL query copying
- **Loading States**: Visual feedback during processing
- **Error Handling**: Clear error messages

## 📋 Tech Stack

### Backend
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL
- **AI**: Google Generative AI (Gemini)
- **Validation**: express-validator

### Frontend
- **Library**: React 18
- **Styling**: Custom CSS with responsive design
- **HTTP**: Axios
- **Build Tool**: Create React App

## 🚀 Quick Start

### Prerequisites
- Node.js 16+ and npm
- PostgreSQL 12+
- Google Gemini API Key

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` with your configuration:
```
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-2.5-flash
PORT=5001
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000
API_PUBLIC_URL=http://localhost:5001
APP_DATABASE_URL=
CREDENTIAL_ENCRYPTION_KEY=
ALLOWED_DATABASE_PORTS=5432,6543
MAX_QUERY_ROWS=500
QUERY_TIMEOUT_MS=8000
EXPENSIVE_QUERY_ROW_LIMIT=100000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:5001/api/auth/google/callback
EMAIL_DELIVERY_MODE=console
GROK_API_KEY=
GROK_MODEL=grok-3-mini
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

### 2. Database Setup

```bash
psql -U postgres -f ../database/schema.sql
```

### 3. Start Backend

```bash
npm run dev
```

Backend runs on `http://localhost:5001`

### 4. Frontend Setup

```bash
cd frontend
npm install
npm start
```

Frontend runs on `http://localhost:3000`

### Connect a database

When SQLMind opens, choose one of these connection modes:

- **Local PostgreSQL** uses the credentials from `backend/.env`.
- **Cloud PostgreSQL** accepts a standard `postgresql://` connection URL from providers such as Neon, Supabase, Render, or Railway. Include `sslmode=require` when required by your provider.

Cloud connection URLs are never stored in browser storage. If you choose “Save this connection”, the backend encrypts the URL, stores only encrypted credential material, and never returns the original URL back to the frontend. Temporary connection pools still expire after 30 minutes of inactivity.

For production, use a separate `APP_DATABASE_URL` for SQLMind’s own users/organizations/saved-connection tables, set a stable `CREDENTIAL_ENCRYPTION_KEY`, and run behind HTTPS.

## 📁 Project Structure

```
SQL-NLP/
├── backend/
│   ├── src/
│   │   ├── server.js              # Main Express app
│   │   ├── routes/
│   │   │   └── sql.routes.js      # API routes
│   │   ├── controllers/
│   │   │   └── sql.controller.js  # Business logic
│   │   ├── config/
│   │   │   └── database.js        # Database connection
│   │   ├── utils/
│   │   │   ├── gemini.js          # Gemini API integration
│   │   │   └── security.js        # SQL validation
│   │   └── middleware/            # Express middleware
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.js                 # Main component
│   │   ├── components/
│   │   │   ├── QueryInput.js      # Input form
│   │   │   ├── SQLDisplay.js      # SQL display
│   │   │   ├── ResultsTable.js    # Results table
│   │   │   └── Explanation.js     # Query explanation
│   │   ├── styles/
│   │   │   └── index.css          # Global styles
│   │   ├── utils/
│   │   ├── config/
│   │   │   └── api.js             # API config
│   │   └── index.js
│   ├── public/
│   │   └── index.html
│   └── package.json
├── database/
│   ├── schema.sql                 # Database schema
│   └── README.md                  # Database docs
└── docs/
    ├── API.md                     # API documentation
    ├── SECURITY.md                # Security guidelines
    └── DEPLOYMENT.md              # Deployment guide
```

## 🔐 Security Features

### SQL Query Validation
- ✅ Only SELECT queries allowed
- ❌ Blocks: DROP, DELETE, UPDATE, INSERT, ALTER, TRUNCATE, CREATE, GRANT, REVOKE
- 🛡️ Prevents comment-based injection
- ✔️ Server-side validation on all queries

### Database Security
- Signup/login required before database access
- Password signup requires email verification before login
- Google OAuth users are marked verified from Google profile email
- Database connections are scoped to organizations/workspaces
- Saved database URLs are encrypted server-side
- Remembered AI API keys are encrypted server-side and never returned to the browser
- Saved credentials are never exposed after saving
- Cloud database URLs are checked to block private-network/localhost targets
- Query execution uses row limits, statement timeouts, query-plan warnings, and expensive-query blocking
- Environment variables for sensitive data
- Parameterized queries (via pg library)
- CORS enabled only for trusted origins

## 📚 API Documentation

### Endpoints

#### GET `/api/sql/schema`
Get database schema information.

**Response:**
```json
{
  "success": true,
  "schema": {
    "employees": ["id (integer)", "name (character varying)", ...],
    "projects": [...]
  }
}
```

#### POST `/api/sql/convert`
Convert natural language to SQL.

**Request:**
```json
{
  "question": "Show employees earning more than 50000"
}
```

**Response:**
```json
{
  "success": true,
  "sql": "SELECT * FROM employees WHERE salary > 50000;",
  "question": "Show employees earning more than 50000"
}
```

#### POST `/api/sql/execute`
Execute a SQL query.

**Request:**
```json
{
  "sql": "SELECT * FROM employees WHERE salary > 50000;"
}
```

**Response:**
```json
{
  "success": true,
  "data": [
    {"id": 1, "name": "John Doe", "salary": 95000},
    ...
  ],
  "rowCount": 3,
  "columns": [...]
}
```

#### POST `/api/sql/explain`
Generate explanation for a SQL query.

**Request:**
```json
{
  "sql": "SELECT * FROM employees WHERE salary > 50000;",
  "question": "Show employees earning more than 50000"
}
```

**Response:**
```json
{
  "success": true,
  "explanation": "This query retrieves all employees whose salary is greater than 50000..."
}
```

## 🧪 Example Queries

Try these natural language questions:

1. **"Show employees earning more than 50000"**
   ```sql
   SELECT * FROM employees WHERE salary > 50000;
   ```

2. **"List employees by department"**
   ```sql
   SELECT department, COUNT(*) as count FROM employees GROUP BY department;
   ```

3. **"Get all Engineering department employees"**
   ```sql
   SELECT * FROM employees WHERE department = 'Engineering';
   ```

4. **"Show me projects in progress"**
   ```sql
   SELECT name, start_date, end_date FROM projects WHERE status = 'In Progress';
   ```

5. **"Count employees per department"**
   ```sql
   SELECT department, COUNT(*) FROM employees GROUP BY department;
   ```

## 🌐 Environment Variables

### Backend (.env)
```
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
PORT=5001
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
```

### Frontend (.env)
```
REACT_APP_API_URL=http://localhost:5001/api
```

## 📦 Dependencies

### Backend
- `express`: Web framework
- `pg`: PostgreSQL client
- `@google/generative-ai`: Gemini API
- `cors`: CORS middleware
- `dotenv`: Environment variable management
- `body-parser`: Request body parsing
- `express-validator`: Input validation

### Frontend
- `react`: UI library
- `react-dom`: React DOM rendering
- `axios`: HTTP client
- `react-scripts`: Build tools

## 🛠️ Development

### Backend Development
```bash
cd backend
npm run dev  # Runs with nodemon
```

### Frontend Development
```bash
cd frontend
npm start  # Runs on http://localhost:3000
```

### Database
```bash
# Access database
psql -U postgres -d sqlmind_db

# Common queries
SELECT * FROM employees;
SELECT * FROM projects;
SELECT * FROM departments;
```

## 📊 Database Schema

### employees
- id (PRIMARY KEY)
- name
- department
- salary
- hire_date
- email (UNIQUE)
- created_at

### departments
- id (PRIMARY KEY)
- name (UNIQUE)
- location
- created_at

### projects
- id (PRIMARY KEY)
- name
- description
- start_date
- end_date
- status
- created_at

## 🐛 Error Handling

The application handles various error scenarios:
- Invalid SQL queries
- Database connection errors
- Gemini API failures
- Security violations
- Invalid user input

All errors are logged and returned with meaningful messages.

## ✅ Testing

### Manual Testing

1. **Test Security Validation**
   ```
   Input: "DROP TABLE employees"
   Expected: Error - "Only SELECT queries are allowed"
   ```

2. **Test SQL Generation**
   ```
   Input: "Show employees from Engineering"
   Expected: Valid SELECT query
   ```

3. **Test Query Execution**
   ```
   Execute generated queries and verify results
   ```

## 🚀 Deployment

### Local Production Build

**Backend:**
```bash
cd backend
NODE_ENV=production npm start
```

**Frontend:**
```bash
cd frontend
npm run build
# Deploy build/ folder to CDN or web server
```

### Docker Deployment (Optional)

See `DEPLOYMENT.md` for Docker setup instructions.

## 📄 License

MIT License - see LICENSE file for details

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'Add AmazingFeature'`)
4. Push to branch (`git push origin feature/AmazingFeature`)
5. Open Pull Request

## 📞 Support

For issues or questions:
1. Check existing documentation
2. Review error messages
3. Check database schema
4. Verify API credentials

## 🎯 Future Enhancements

- [ ] Query history
- [ ] Saved queries
- [ ] Multiple database support
- [ ] Advanced filtering
- [ ] Data export (CSV, JSON)
- [ ] User authentication
- [ ] Query performance metrics
- [ ] Chart visualization
- [ ] Complex JOIN support
- [ ] Transaction support

---

**SQLMind v1.0.0** - Powered by Google Gemini
