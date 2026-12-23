const express = require('express');
const router = express.Router();
const sqlController = require('../controllers/sql.controller');
const requireDatabaseConnection = require('../middleware/databaseConnection');
const requireAuthentication = require('../middleware/authentication');
const { requireMembership } = require('../utils/organizations');

router.use(requireAuthentication, requireMembership, requireDatabaseConnection);

// Get rich database, table, and column metadata
router.get('/database-info', sqlController.getDatabaseInfo);

// Preview safe sample rows from a public table
router.get('/tables/:tableName/sample', sqlController.getTableSample);

// Get database schema
router.get('/schema', sqlController.getSchema);

// Convert natural language to SQL
router.post('/convert', sqlController.convertToSQL);

// Execute SQL query
router.post('/execute', sqlController.executeQuery);

// Generate explanation
router.post('/explain', sqlController.generateQueryExplanation);

// Ask AI follow-up questions about returned results
router.post('/follow-up', sqlController.followUpInsight);

module.exports = router;
