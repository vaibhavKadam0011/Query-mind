const RESTRICTED_KEYWORDS = [
  'DROP',
  'DELETE',
  'UPDATE',
  'INSERT',
  'ALTER',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
  'CREATE',
  'COPY',
  'CALL',
  'DO',
  'EXECUTE',
  'LOCK',
  'MERGE',
  'INTO'
];

const RESTRICTED_SCHEMAS = ['sqlmind_app'];

function validateSQLSecurity(query) {
  const upperQuery = query.toUpperCase().trim();

  // Check if query starts with SELECT
  if (!upperQuery.startsWith('SELECT')) {
    return {
      isValid: false,
      reason: 'Only SELECT queries are allowed'
    };
  }

  if (upperQuery.includes('/*') || upperQuery.includes('--')) {
    return {
      isValid: false,
      reason: 'Comments are not allowed in SQL queries'
    };
  }

  const withoutTrailingSemicolon = upperQuery.replace(/;\s*$/, '');
  if (withoutTrailingSemicolon.includes(';')) {
    return {
      isValid: false,
      reason: 'Only one SELECT statement is allowed'
    };
  }

  // Check for restricted keywords
  for (const keyword of RESTRICTED_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`, 'i').test(query)) {
      return {
        isValid: false,
        reason: `Query contains restricted keyword: ${keyword}`
      };
    }
  }

  for (const schema of RESTRICTED_SCHEMAS) {
    if (new RegExp(`\\b${schema}\\s*\\.`, 'i').test(query)) {
      return {
        isValid: false,
        reason: `Queries cannot access internal schema: ${schema}`
      };
    }
  }

  return {
    isValid: true,
    reason: 'Query passed security validation'
  };
}

module.exports = {
  validateSQLSecurity
};
