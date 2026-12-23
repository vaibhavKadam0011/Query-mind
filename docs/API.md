# API Documentation

## Base URL
```
http://localhost:5001/api
```

## Authentication
Currently, no authentication is required. Future versions will implement API keys.

## Response Format

All endpoints return JSON responses with the following structure:

### Success Response
```json
{
  "success": true,
  "data": {...}
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error message"
}
```

## Endpoints

### 1. Get Database Schema

**Endpoint:** `GET /sql/schema`

**Description:** Retrieves the database schema including tables and columns.

**Request:**
```bash
curl -X GET http://localhost:5001/api/sql/schema
```

**Response:**
```json
{
  "success": true,
  "schema": {
    "employees": [
      "id (integer)",
      "name (character varying)",
      "department (character varying)",
      "salary (numeric)",
      "hire_date (date)",
      "email (character varying)",
      "created_at (timestamp without time zone)"
    ],
    "projects": [
      "id (integer)",
      "name (character varying)",
      ...
    ]
  }
}
```

**Status Codes:**
- 200: Success
- 500: Server error

---

### 2. Convert Natural Language to SQL

**Endpoint:** `POST /sql/convert`

**Description:** Converts a natural language question to SQL using Gemini API.

**Request:**
```bash
curl -X POST http://localhost:5001/api/sql/convert \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Show employees earning more than 50000"
  }'
```

**Request Body:**
```json
{
  "question": "string (required) - The natural language question"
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

**Status Codes:**
- 200: Success
- 400: Missing or invalid question
- 403: Security violation detected
- 500: Server error

**Error Examples:**
```json
{
  "success": false,
  "error": "Question is required"
}
```

```json
{
  "success": false,
  "error": "Query contains restricted keyword: DROP"
}
```

---

### 3. Execute SQL Query

**Endpoint:** `POST /sql/execute`

**Description:** Executes a SQL query and returns results.

**Request:**
```bash
curl -X POST http://localhost:5001/api/sql/execute \
  -H "Content-Type: application/json" \
  -d '{
    "sql": "SELECT * FROM employees WHERE salary > 50000;"
  }'
```

**Request Body:**
```json
{
  "sql": "string (required) - The SQL query to execute"
}
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "John Doe",
      "department": "Engineering",
      "salary": 95000,
      "hire_date": "2020-01-15",
      "email": "john.doe@company.com",
      "created_at": "2024-01-15T10:00:00.000Z"
    },
    {
      "id": 3,
      "name": "Bob Johnson",
      "department": "Engineering",
      "salary": 105000,
      "hire_date": "2018-06-10",
      "email": "bob.johnson@company.com",
      "created_at": "2024-01-15T10:00:00.000Z"
    }
  ],
  "rowCount": 2,
  "columns": [
    {"name": "id", "type": 23},
    {"name": "name", "type": 1043},
    ...
  ]
}
```

**Status Codes:**
- 200: Success
- 400: Missing or invalid SQL
- 403: Security violation
- 500: Query execution error

**Error Examples:**
```json
{
  "success": false,
  "error": "SQL query is required"
}
```

```json
{
  "success": false,
  "error": "Only SELECT queries are allowed"
}
```

```json
{
  "success": false,
  "error": "relation \"invalid_table\" does not exist"
}
```

---

### 4. Generate Query Explanation

**Endpoint:** `POST /sql/explain`

**Description:** Generates an AI-powered explanation of a SQL query.

**Request:**
```bash
curl -X POST http://localhost:5001/api/sql/explain \
  -H "Content-Type: application/json" \
  -d '{
    "sql": "SELECT * FROM employees WHERE salary > 50000;",
    "question": "Show employees earning more than 50000"
  }'
```

**Request Body:**
```json
{
  "sql": "string (required) - The SQL query",
  "question": "string (optional) - Original natural language question"
}
```

**Response:**
```json
{
  "success": true,
  "explanation": "This query retrieves all employees whose salary exceeds 50000. It will display all columns from the employees table for matching records, showing their id, name, department, salary, hire date, email, and creation timestamp."
}
```

**Status Codes:**
- 200: Success
- 400: Missing SQL query
- 500: Server error

---

## Security Validations

All queries are validated before execution:

### Allowed
- ✅ SELECT queries
- ✅ JOINs
- ✅ Subqueries
- ✅ Aggregations (GROUP BY, COUNT, SUM, AVG, etc.)
- ✅ Sorting and Limiting
- ✅ WHERE clauses

### Blocked
- ❌ DROP
- ❌ DELETE
- ❌ UPDATE
- ❌ INSERT
- ❌ ALTER
- ❌ TRUNCATE
- ❌ CREATE
- ❌ GRANT
- ❌ REVOKE

### Validation Examples

**Invalid Query:**
```json
Request:
{
  "sql": "DELETE FROM employees WHERE id = 1;"
}

Response:
{
  "success": false,
  "error": "Only SELECT queries are allowed"
}
```

**Comment Injection Attempt:**
```json
Request:
{
  "sql": "SELECT * FROM employees; -- DROP TABLE employees;"
}

Response (Allowed):
{
  "success": true,
  "data": [...]
}
```

---

## Rate Limiting

Currently, no rate limiting is implemented. Production deployment should include:
- API key requirement
- Request rate limiting (e.g., 100 requests/minute)
- IP-based throttling

---

## Error Codes

| Code | Message | Cause |
|------|---------|-------|
| 400 | Question/SQL is required | Empty input |
| 400 | Invalid input format | Malformed JSON |
| 403 | Only SELECT queries allowed | Non-SELECT query |
| 403 | Query contains restricted keyword | Blocked SQL keyword |
| 500 | Failed to fetch database schema | Database connection error |
| 500 | Failed to convert to SQL | Gemini API error |
| 500 | Failed to execute query | SQL syntax error |
| 500 | Failed to generate explanation | Gemini API error |

---

## Example Workflows

### Complete Workflow

1. **Get Schema** (Optional)
   ```
   GET /sql/schema
   ```

2. **Convert Question to SQL**
   ```
   POST /sql/convert
   Body: {"question": "..."}
   Response: {"sql": "..."}
   ```

3. **Execute Query**
   ```
   POST /sql/execute
   Body: {"sql": "..."}
   Response: {"data": [...]}
   ```

4. **Generate Explanation**
   ```
   POST /sql/explain
   Body: {"sql": "...", "question": "..."}
   Response: {"explanation": "..."}
   ```

### Quick Execute

If you already have SQL:

1. **Execute Query**
   ```
   POST /sql/execute
   Body: {"sql": "..."}
   ```

2. **Generate Explanation** (Optional)
   ```
   POST /sql/explain
   Body: {"sql": "..."}
   ```

---

## Testing with cURL

```bash
# Get schema
curl http://localhost:5001/api/sql/schema

# Convert question
curl -X POST http://localhost:5001/api/sql/convert \
  -H "Content-Type: application/json" \
  -d '{"question": "Show all employees"}'

# Execute query
curl -X POST http://localhost:5001/api/sql/execute \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT * FROM employees;"}'

# Explain query
curl -X POST http://localhost:5001/api/sql/explain \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT * FROM employees;", "question": "Show all employees"}'
```

---

## Postman Collection

Import this into Postman for easy API testing:

```json
{
  "info": {
    "name": "SQLMind API",
    "version": "1.0"
  },
  "item": [
    {
      "name": "Get Schema",
      "request": {
        "method": "GET",
        "url": "{{base_url}}/sql/schema"
      }
    },
    {
      "name": "Convert to SQL",
      "request": {
        "method": "POST",
        "url": "{{base_url}}/sql/convert",
        "body": {
          "mode": "raw",
          "raw": "{\"question\": \"Show employees earning more than 50000\"}"
        }
      }
    },
    {
      "name": "Execute Query",
      "request": {
        "method": "POST",
        "url": "{{base_url}}/sql/execute",
        "body": {
          "mode": "raw",
          "raw": "{\"sql\": \"SELECT * FROM employees WHERE salary > 50000;\"}"
        }
      }
    },
    {
      "name": "Explain Query",
      "request": {
        "method": "POST",
        "url": "{{base_url}}/sql/explain",
        "body": {
          "mode": "raw",
          "raw": "{\"sql\": \"SELECT * FROM employees WHERE salary > 50000;\", \"question\": \"Show employees earning more than 50000\"}"
        }
      }
    }
  ]
}
```

Set `base_url` to `http://localhost:5001/api`

---

## Version History

- **v1.0.0** (Current)
  - Initial release
  - Natural language to SQL conversion
  - Query execution
  - Explanation generation
  - Security validation

---

Last Updated: 2024
