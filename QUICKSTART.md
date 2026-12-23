# SQLMind - Quick Start Guide

## 🚀 30-Second Setup

### Option 1: Local Setup (Recommended for Development)

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env
# Edit .env with your Gemini API key and database credentials
npm run dev

# 2. Frontend (new terminal)
cd frontend
npm install
npm start

# 3. Database (PostgreSQL must be running)
psql -U postgres -f ../database/schema.sql
```

### Option 2: Docker Setup (Recommended for Production)

```bash
# 1. Set your Gemini API key
export GEMINI_API_KEY=your_key_here

# 2. Start services
docker-compose up -d

# 3. Done! Access at http://localhost:3000
```

---

## ✅ Verify Installation

1. **Backend Health Check**
   ```bash
   curl http://localhost:5001/health
   # Should return: {"status":"ok","message":"SQLMind Backend is running"}
   ```

2. **Frontend**
   Open http://localhost:3000 in your browser

3. **Database**
   ```bash
   psql -U postgres -d sqlmind_db -c "SELECT COUNT(*) FROM employees;"
   # Should return: count
   # -------
   #     6
   ```

---

## 📝 Environment Setup

### Backend .env
```
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
PORT=5001
```

### Get Gemini API Key
1. Go to https://ai.google.dev/
2. Click "Get API Key"
3. Create a new project or select existing
4. Copy your API key to .env

---

## 🧪 First Query

1. Open http://localhost:3000
2. Type: "Show employees earning more than 50000"
3. Click "Generate SQL"
4. Click "Run Query"
5. See results!

---

## 🆘 Troubleshooting

### Backend won't start
```bash
# Check if port 5001 is in use
lsof -i :5001

# Check database connection
psql -U postgres -d sqlmind_db -c "SELECT 1;"
```

### Frontend API errors
```bash
# Verify backend is running
curl http://localhost:5001/health

# Check backend .env has correct database credentials
```

### Database not found
```bash
# Create database and tables
psql -U postgres -f database/schema.sql

# Verify
psql -U postgres -d sqlmind_db -c "\dt"
```

---

## 📚 Documentation

- [Full README](./README.md) - Complete project overview
- [API Documentation](./docs/API.md) - API endpoints and examples
- [Security Guide](./docs/SECURITY.md) - Security best practices
- [Deployment Guide](./docs/DEPLOYMENT.md) - Production deployment
- [Contributing](./docs/CONTRIBUTING.md) - How to contribute

---

## 🎯 Example Questions to Try

1. "Show all employees"
2. "List employees in Engineering department"
3. "Count employees by department"
4. "Show projects in progress"
5. "Get employees with salary above 70000"
6. "How many employees are there total"

---

## 💡 Tips

- **Copy SQL**: Use the 📋 button to copy generated SQL
- **SQL Review**: Always review generated SQL before executing
- **New Question**: Click "Reset" to start a new query
- **Schema Info**: View database schema in API response

---

## 🐛 Need Help?

Check these in order:
1. Review the error message carefully
2. Check backend logs: `npm run dev`
3. Verify all credentials in .env
4. Check database is running and has data
5. Review [Security Guide](./docs/SECURITY.md) if query is rejected

---

**Ready to go? Start with `npm run dev` in backend and `npm start` in frontend!**
