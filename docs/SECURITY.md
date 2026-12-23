# Security Guidelines

## Overview

SQLMind implements multiple layers of security to protect the database and users:

1. **Query Validation**
2. **Database Access Control**
3. **API Security**
4. **Environment Variables**
5. **Error Handling**

---

## 1. Query Validation

### Server-Side Validation

All SQL queries are validated **before** execution on the server:

```javascript
// security.js
const RESTRICTED_KEYWORDS = ['DROP', 'DELETE', 'UPDATE', 'INSERT', 'ALTER', 'TRUNCATE', 'GRANT', 'REVOKE', 'CREATE'];

function validateSQLSecurity(query) {
  const upperQuery = query.toUpperCase().trim();

  // 1. Check if query starts with SELECT
  if (!upperQuery.startsWith('SELECT')) {
    return { isValid: false, reason: 'Only SELECT queries are allowed' };
  }

  // 2. Check for restricted keywords
  for (const keyword of RESTRICTED_KEYWORDS) {
    if (upperQuery.includes(` ${keyword} `) || upperQuery.includes(`\n${keyword} `)) {
      return { isValid: false, reason: `Query contains restricted keyword: ${keyword}` };
    }
  }

  // 3. Check comments for hidden commands
  const commentRemoved = upperQuery.split('--')[0].split('/*')[0];
  for (const keyword of RESTRICTED_KEYWORDS) {
    if (commentRemoved.includes(` ${keyword} `)) {
      return { isValid: false, reason: `Query contains restricted keyword: ${keyword}` };
    }
  }

  return { isValid: true, reason: 'Query passed security validation' };
}
```

### Blocked Operations

| Operation | Reason |
|-----------|--------|
| DROP | Deletes tables, databases, or indexes |
| DELETE | Removes data |
| UPDATE | Modifies data |
| INSERT | Adds new data |
| ALTER | Changes schema |
| TRUNCATE | Removes all rows |
| CREATE | Creates new objects |
| GRANT/REVOKE | Changes permissions |

### Allowed Operations

- ✅ SELECT (all variations)
- ✅ WHERE clauses
- ✅ JOINs
- ✅ Subqueries
- ✅ Aggregations (GROUP BY, COUNT, SUM, AVG, MIN, MAX)
- ✅ HAVING clauses
- ✅ ORDER BY
- ✅ LIMIT
- ✅ Aliases
- ✅ DISTINCT
- ✅ UNION
- ✅ CASE statements
- ✅ Window functions

---

## 2. Database Access Control

### User Roles

```sql
-- Create read-only user for SQLMind
CREATE ROLE sqlmind_user WITH LOGIN PASSWORD 'strong_password';

-- Grant select on all tables
GRANT CONNECT ON DATABASE sqlmind_db TO sqlmind_user;
GRANT USAGE ON SCHEMA public TO sqlmind_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO sqlmind_user;

-- Ensure future tables have these permissions
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO sqlmind_user;
```

### Connection String

```javascript
// Use least privilege user
const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: process.env.DATABASE_PORT,
  database: process.env.DATABASE_NAME,
  user: 'sqlmind_user',      // Read-only user
  password: process.env.DATABASE_PASSWORD
});
```

### Parameterized Queries

The `pg` library automatically uses parameterized queries:

```javascript
// Safe: Parameters are properly escaped
const result = await pool.query(
  'SELECT * FROM employees WHERE salary > $1',
  [50000]
);

// NOT recommended: Concatenation (vulnerable to injection)
const unsafe = await pool.query(
  `SELECT * FROM employees WHERE salary > ${userInput}`
);
```

---

## 3. API Security

### CORS Configuration

```javascript
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));
```

**Production Setup:**
```javascript
// .env
CORS_ORIGIN=https://yourdomain.com

// Backend
const allowedOrigins = process.env.CORS_ORIGIN.split(',');
app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
```

### Input Validation

```javascript
// Validate request body
app.post('/api/sql/convert', (req, res) => {
  const { question } = req.body;

  // Check if question exists
  if (!question || question.trim() === '') {
    return res.status(400).json({
      success: false,
      error: 'Question is required'
    });
  }

  // Check length (prevent DoS)
  if (question.length > 5000) {
    return res.status(400).json({
      success: false,
      error: 'Question too long'
    });
  }

  // Process...
});
```

### Rate Limiting (Recommended)

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 100,                   // 100 requests per window
  message: 'Too many requests'
});

app.use('/api/', limiter);
```

### API Key Authentication (Optional)

```javascript
const authMiddleware = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  
  if (!apiKey || apiKey !== process.env.API_KEY) {
    return res.status(401).json({
      success: false,
      error: 'Invalid API key'
    });
  }
  
  next();
};

app.use('/api/', authMiddleware);
```

---

## 4. Environment Variables

### Required Configuration

Create `.env` file (never commit to version control):

```bash
# .env (NOT in git)
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=sqlmind_user
DATABASE_PASSWORD=very_strong_password_here
GEMINI_API_KEY=your_gemini_api_key_here
PORT=5000
NODE_ENV=production
CORS_ORIGIN=https://yourdomain.com
API_KEY=your_secret_api_key
```

### .gitignore

```
# .gitignore
.env
.env.local
.env.*.local
node_modules/
build/
dist/
.DS_Store
```

### Environment Variable Template

```bash
cp .env.example .env
# Edit .env with actual values
```

---

## 5. Error Handling

### Don't Expose Sensitive Information

```javascript
// ❌ BAD: Exposes database structure
catch (error) {
  res.json({
    error: error.message  // "column 'password' does not exist"
  });
}

// ✅ GOOD: Generic error message
catch (error) {
  console.error('Database error:', error);
  res.status(500).json({
    success: false,
    error: 'Query execution failed'
  });
}
```

### Error Logging

```javascript
// Log errors for debugging (never expose to client)
console.error('SQL Error:', {
  query: sql,
  error: error.message,
  timestamp: new Date().toISOString(),
  user: req.ip
});
```

---

## 6. Gemini API Security

### API Key Protection

```javascript
// ❌ DON'T expose API key to frontend
// ❌ DON'T log API key

// ✅ DO keep API key in backend .env
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ✅ DO rotate API keys regularly
// ✅ DO set usage limits in Gemini dashboard
```

### Request Limits

```javascript
// Set timeout to prevent hanging requests
const result = await model.generateContent(prompt, {
  timeout: 30000  // 30 seconds
});
```

---

## 7. Database Security Checklist

- [ ] PostgreSQL password is strong (16+ characters)
- [ ] Database runs on localhost or private network (not exposed to internet)
- [ ] Read-only user created for SQLMind application
- [ ] Sensitive columns (passwords, tokens) are not queried
- [ ] Database backups are encrypted
- [ ] SSL/TLS enabled for database connections (production)
- [ ] Regular security audits scheduled

### PostgreSQL Connection with SSL

```javascript
const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: process.env.DATABASE_PORT,
  database: process.env.DATABASE_NAME,
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});
```

---

## 8. Frontend Security

### API URL Protection

```javascript
// ✅ GOOD: Use environment variables
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

// ❌ BAD: Hardcoded URLs
const API_BASE_URL = 'http://localhost:5001/api';
```

### XSS Prevention

```javascript
// ✅ GOOD: React automatically escapes content
<div>{userInput}</div>

// ❌ BAD: HTML injection
<div dangerouslySetInnerHTML={{__html: userInput}} />
```

### CSRF Protection

```javascript
// For production, implement CSRF tokens
// Include in all POST requests
const csrfToken = document.querySelector('meta[name="csrf-token"]').content;

fetch('/api/sql/execute', {
  method: 'POST',
  headers: {
    'X-CSRF-Token': csrfToken,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({sql})
});
```

---

## 9. Production Deployment Checklist

- [ ] All `.env` secrets are set
- [ ] Database user has minimal permissions
- [ ] CORS restricted to specific domain
- [ ] HTTPS/SSL enabled
- [ ] Rate limiting configured
- [ ] API key authentication enabled
- [ ] Error logging set up
- [ ] Firewall rules configured
- [ ] Database backups automated
- [ ] Monitoring and alerts enabled
- [ ] Security headers added
- [ ] API documentation updated with security info

### Security Headers

```javascript
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
```

---

## 10. Incident Response

### If API Key is Compromised

1. Immediately regenerate Gemini API key
2. Update `.env` with new key
3. Restart backend service
4. Audit API usage logs
5. Rotate database password

### If Database is Breached

1. Stop application
2. Change database password
3. Audit database logs
4. Restore from backup if needed
5. Review security measures
6. Notify users if personal data exposed

---

## Resources

- [PostgreSQL Security](https://www.postgresql.org/docs/current/sql-syntax.html)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [Google Generative AI Security](https://ai.google.dev/docs)

---

## Questions?

For security questions or vulnerability reports, please contact the development team.

**Never publicly disclose security vulnerabilities. Report privately first.**

---

Last Updated: 2024
