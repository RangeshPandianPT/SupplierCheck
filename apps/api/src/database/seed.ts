import mysql from 'mysql2/promise';
import { loadConfig } from '../config/env.js';
import { hashPassword, newId } from '../utils/crypto.js';
import { MySqlStore } from './mysqlStore.js';

async function seed(): Promise<void> {
  const config = loadConfig();
  if (config.NODE_ENV === 'production') {
    throw new Error('Refusing to run demo seed in production environment');
  }

  const pool = mysql.createPool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    connectionLimit: 5,
  });

  const store = new MySqlStore(pool);

  try {
    const demoEmail = 'demo@ambattur-castings.example.com';
    let user = await store.findUserByEmail(demoEmail);
    if (!user) {
      user = await store.createUser({
        id: newId(),
        name: 'Demo Owner',
        email: demoEmail,
        passwordHash: await hashPassword('DemoPass123!', config.BCRYPT_ROUNDS),
      });
    }

    const workspaces = await store.listWorkspacesForUser(user.id);
    if (workspaces.length === 0) {
      const ws = await store.createWorkspaceWithOwner({
        workspaceId: newId(),
        memberId: newId(),
        ownerUserId: user.id,
        name: 'Ambattur Precision Castings (Demo)',
        businessType: 'manufacturer',
        timezone: 'Asia/Kolkata',
      });
      await store.upsertBusinessProfile({
        id: newId(),
        workspaceId: ws.id,
        legalName: 'Ambattur Precision Castings Pvt Ltd (Demo)',
        tradeName: 'Ambattur Castings',
        gstin: null,
        addressLine1: 'Plot 42, Ambattur Industrial Estate',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: '600058',
      });
      console.log(`Seeded demo workspace: ${ws.name}`);
    } else {
      console.log('Demo workspace already exists.');
    }
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
