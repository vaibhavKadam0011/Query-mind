require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

// Import routes
const sqlRoutes = require('./routes/sql.routes');
const connectionRoutes = require('./routes/connection.routes');
const authRoutes = require('./routes/auth.routes');
const organizationRoutes = require('./routes/organization.routes');
const workspaceRoutes = require('./routes/workspace.routes');
const aiSettingsRoutes = require('./routes/aiSettings.routes');
const { initializeAppDatabase } = require('./config/appDatabase');

// Initialize Express app
const app = express();

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true
}));
app.use(bodyParser.json({ limit: '20kb' }));
app.use(bodyParser.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'SQLMind Backend is running' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/ai-settings', aiSettingsRoutes);
app.use('/api/sql', sqlRoutes);
app.use('/api/connections', connectionRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: true,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: true,
    message: 'Route not found'
  });
});

// Start server
const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await initializeAppDatabase();
    app.listen(PORT, () => {
      console.log(`SQLMind Backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start SQLMind Backend:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
