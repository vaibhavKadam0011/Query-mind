# Deployment Guide

## Table of Contents
1. [Local Deployment](#local-deployment)
2. [Docker Deployment](#docker-deployment)
3. [Cloud Deployment](#cloud-deployment)
4. [Environment Configuration](#environment-configuration)
5. [Monitoring](#monitoring)

---

## Local Deployment

### Prerequisites
- Node.js 16+ and npm
- PostgreSQL 12+
- Google Gemini API Key

### Step 1: Database Setup

```bash
# Install PostgreSQL (macOS)
brew install postgresql

# Start PostgreSQL
brew services start postgresql

# Create database and tables
psql -U postgres -f database/schema.sql

# Verify
psql -U postgres -d sqlmind_db -c "\dt"
```

### Step 2: Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env with your credentials
nano .env
```

```env
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
GEMINI_API_KEY=your_gemini_api_key
PORT=5001
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
```

### Step 3: Start Backend

```bash
# Development with hot reload
npm run dev

# Or production
NODE_ENV=production npm start
```

Backend: `http://localhost:5001`

### Step 4: Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Create .env file
echo "REACT_APP_API_URL=http://localhost:5001/api" > .env

# Start development server
npm start
```

Frontend: `http://localhost:3000`

---

## Docker Deployment

### Prerequisites
- Docker
- Docker Compose

### Step 1: Create Dockerfile for Backend

```dockerfile
# backend/Dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 5000

CMD ["node", "src/server.js"]
```

### Step 2: Create Dockerfile for Frontend

```dockerfile
# frontend/Dockerfile
FROM node:18-alpine as build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production image
FROM nginx:alpine

COPY --from=build /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

### Step 3: Create nginx.conf

```nginx
# frontend/nginx.conf
server {
    listen 80;
    location / {
        root /usr/share/nginx/html;
        try_files $uri /index.html;
    }
    location /api {
        proxy_pass http://backend:5000/api;
    }
}
```

### Step 4: Create docker-compose.yml

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: sqlmind-db
    environment:
      POSTGRES_DB: sqlmind_db
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - ./database/schema.sql:/docker-entrypoint-initdb.d/schema.sql
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    container_name: sqlmind-backend
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      DATABASE_HOST: postgres
      DATABASE_PORT: 5432
      DATABASE_NAME: sqlmind_db
      DATABASE_USER: postgres
      DATABASE_PASSWORD: postgres
      GEMINI_API_KEY: ${GEMINI_API_KEY}
      PORT: 5000
      NODE_ENV: production
      CORS_ORIGIN: http://localhost
    ports:
      - "5001:5000"
    restart: unless-stopped

  frontend:
    build: ./frontend
    container_name: sqlmind-frontend
    depends_on:
      - backend
    ports:
      - "80:80"
    restart: unless-stopped

volumes:
  postgres_data:
```

### Step 5: Deploy with Docker Compose

```bash
# Set environment variables
export GEMINI_API_KEY=your_key_here

# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

Access at: `http://localhost`

---

## Cloud Deployment

### Heroku Deployment

#### Backend

```bash
cd backend

# Create Heroku app
heroku create sqlmind-backend

# Add PostgreSQL
heroku addons:create heroku-postgresql:hobby-dev

# Set environment variables
heroku config:set GEMINI_API_KEY=your_key
heroku config:set NODE_ENV=production

# Deploy
git push heroku main

# View logs
heroku logs --tail
```

#### Frontend

```bash
cd frontend

# Create React app with Heroku buildpack
heroku create sqlmind-frontend

# Set API URL
heroku config:set REACT_APP_API_URL=https://sqlmind-backend.herokuapp.com/api

# Deploy
git push heroku main
```

### AWS Deployment

#### EC2 + RDS

1. **Launch EC2 Instance**
   - Ubuntu 20.04 LTS
   - t3.micro
   - Security group: Allow ports 80, 443, 5000

2. **Setup on EC2**

```bash
# Connect to instance
ssh -i key.pem ubuntu@instance-ip

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Clone repository
git clone your-repo-url
cd SQL-NLP

# Backend setup
cd backend
npm install
cp .env.example .env
# Edit .env with RDS credentials

# Start with PM2
npm install -g pm2
pm2 start src/server.js
pm2 startup
pm2 save

# Frontend setup
cd ../frontend
npm install
npm run build

# Serve with Nginx
sudo apt-get install -y nginx
sudo cp build/* /var/www/html/
```

3. **Setup RDS PostgreSQL**
   - Create PostgreSQL instance
   - Run schema.sql on RDS
   - Update backend connection string

4. **Configure Nginx**

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        root /var/www/html;
        try_files $uri /index.html;
    }

    location /api {
        proxy_pass http://localhost:5001/api;
    }
}
```

### Google Cloud Platform

```bash
# Create App Engine app
gcloud app create

# Deploy backend
cd backend
gcloud app deploy

# Deploy frontend
cd ../frontend
npm run build
gcloud app deploy
```

---

## Environment Configuration

### Production .env Template

```env
# Database
DATABASE_HOST=your-db-host.com
DATABASE_PORT=5432
DATABASE_NAME=sqlmind_db
DATABASE_USER=sqlmind_user
DATABASE_PASSWORD=very_strong_password
DATABASE_SSL=true

# API
GEMINI_API_KEY=your_gemini_key
API_KEY=your_api_key_for_authentication

# Server
PORT=5000
NODE_ENV=production
CORS_ORIGIN=https://yourdomain.com

# Logging
LOG_LEVEL=info
LOG_FILE=/var/log/sqlmind/backend.log
```

### Frontend .env Template

```env
REACT_APP_API_URL=https://api.yourdomain.com/api
REACT_APP_ENVIRONMENT=production
```

---

## Monitoring

### PM2 Monitoring

```bash
# Install PM2
npm install -g pm2

# Start with PM2
pm2 start src/server.js --name "sqlmind-backend"

# Monitor
pm2 monit

# View logs
pm2 logs sqlmind-backend

# Enable auto-start on reboot
pm2 startup
pm2 save
```

### Nginx Monitoring

```bash
# Check Nginx status
sudo systemctl status nginx

# View logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

### Database Monitoring

```bash
# Connect to PostgreSQL
psql -U postgres -d sqlmind_db

# Check connections
SELECT datname, count(*) FROM pg_stat_activity GROUP BY datname;

# Check slow queries
SELECT query, mean_time FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;
```

### Application Monitoring

```bash
# Check API health
curl https://yourdomain.com/health

# Monitor API metrics
curl https://yourdomain.com/metrics
```

---

## SSL/TLS Setup

### Let's Encrypt (Free)

```bash
# Install Certbot
sudo apt-get install -y certbot python3-certbot-nginx

# Get certificate
sudo certbot certonly --nginx -d yourdomain.com

# Auto-renew
sudo certbot renew --dry-run
```

### Nginx Configuration with SSL

```nginx
server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # ... rest of config
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}
```

---

## Backup Strategy

### Database Backups

```bash
# Daily backup
0 2 * * * pg_dump -U postgres sqlmind_db > /backups/sqlmind_$(date +\%Y\%m\%d).sql

# Upload to S3
aws s3 cp /backups/sqlmind_*.sql s3://your-bucket/backups/
```

### Docker Volumes

```bash
# Backup Docker volume
docker run --rm -v sqlmind_postgres_data:/data -v $(pwd):/backup \
  busybox tar czf /backup/postgres_backup.tar.gz /data
```

---

## Performance Optimization

### Database Optimization

```sql
-- Create indexes
CREATE INDEX idx_employees_salary ON employees(salary);
CREATE INDEX idx_employees_department ON employees(department);
CREATE INDEX idx_projects_status ON projects(status);

-- Analyze query performance
EXPLAIN ANALYZE SELECT * FROM employees WHERE salary > 50000;
```

### Backend Optimization

```javascript
// Enable gzip compression
const compression = require('compression');
app.use(compression());

// Connection pooling
const pool = new Pool({
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

---

## Troubleshooting

### Backend won't start

```bash
# Check logs
npm run dev

# Verify database connection
psql -U postgres -d sqlmind_db -c "SELECT version();"

# Check port 5000 is not in use
lsof -i :5001
```

### Frontend API errors

```bash
# Check backend is running
curl http://localhost:5001/health

# Check CORS origin in .env
# Check API URL in frontend .env
```

### Database connection fails

```bash
# Test connection
psql -U postgres -h localhost -d sqlmind_db -c "SELECT 1;"

# Check PostgreSQL is running
ps aux | grep postgres

# Restart PostgreSQL
sudo systemctl restart postgresql
```

---

## Rollback Plan

If deployment fails:

```bash
# Docker rollback
docker-compose down
docker-compose up -d $(previous_version)

# PM2 rollback
pm2 revert sqlmind-backend

# Git rollback
git revert HEAD
git push
```

---

## Post-Deployment Checklist

- [ ] Backend is running
- [ ] Frontend is accessible
- [ ] Database is connected
- [ ] API endpoints are working
- [ ] SSL/TLS is enabled
- [ ] Backups are configured
- [ ] Monitoring is enabled
- [ ] Error logs are setup
- [ ] Health checks pass
- [ ] Performance is acceptable

---

Last Updated: 2024
