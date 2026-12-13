import mysql from 'mysql2/promise';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { MySqlStore } from './database/mysqlStore.js';

const config = loadConfig();

const pool = mysql.createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'Z',
});

const store = new MySqlStore(pool);

const app = createApp({
  config,
  store,
  onResetTokenCreated: (email, rawToken) => {
    if (config.NODE_ENV === 'development') {
      console.log(`[DEV] Password reset token generated for ${email}: ${rawToken}`);
    }
  },
});

const server = app.listen(config.PORT, () => {
  console.log(`Supplier Check API listening on http://localhost:${config.PORT}`);
});

async function shutdown(): Promise<void> {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
