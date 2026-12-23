# Database Setup Instructions

## Prerequisites
- PostgreSQL installed and running

## Setup Steps

1. Create the database and tables:
```bash
psql -U postgres -f schema.sql
```

2. Verify the setup:
```bash
psql -U postgres -d sqlmind_db -c "\dt"
```

3. Update your `.env` file with database credentials:
```
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
```

## Sample Queries to Test

```sql
-- Get all employees earning more than 80000
SELECT * FROM employees WHERE salary > 80000;

-- Get employees by department
SELECT name, department, salary FROM employees WHERE department = 'Engineering';

-- Count employees by department
SELECT department, COUNT(*) as count FROM employees GROUP BY department;

-- Get projects in progress
SELECT name, start_date, end_date FROM projects WHERE status = 'In Progress';
```
