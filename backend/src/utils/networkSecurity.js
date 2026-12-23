const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(address) {
  const normalized = address.replace(/^::ffff:/, '');

  if (net.isIPv4(normalized)) {
    const [a, b] = normalized.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224;
  }

  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    return lower === '::' || lower === '::1' || lower.startsWith('fc') ||
      lower.startsWith('fd') || lower.startsWith('fe8') || lower.startsWith('fe9') ||
      lower.startsWith('fea') || lower.startsWith('feb');
  }

  return true;
}

async function validateCloudDatabaseUrl(connectionString) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('Enter a valid PostgreSQL connection URL');
  }

  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('Only PostgreSQL connection URLs are supported');
  }
  if (!parsed.hostname || !parsed.username || !parsed.password || parsed.pathname.length < 2) {
    throw new Error('The connection URL must include host, database, username, and password');
  }
  if (parsed.hostname === 'localhost' || parsed.hostname.endsWith('.local')) {
    throw new Error('Cloud connections cannot target local network hosts');
  }

  const port = Number(parsed.port || 5432);
  const allowedPorts = (process.env.ALLOWED_DATABASE_PORTS || '5432,6543')
    .split(',').map(Number);
  if (!allowedPorts.includes(port)) {
    throw new Error(`Cloud PostgreSQL port ${port} is not allowed`);
  }

  const addresses = await dns.lookup(parsed.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error('Cloud connections cannot target private or loopback networks');
  }

  if (!parsed.searchParams.has('sslmode')) parsed.searchParams.set('sslmode', 'verify-full');
  return parsed.toString();
}

module.exports = { isPrivateIp, validateCloudDatabaseUrl };
