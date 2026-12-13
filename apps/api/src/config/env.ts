import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().default('supplier_check'),
  DB_PASSWORD: z.string().default('supplier_check_dev'),
  DB_NAME: z.string().default('supplier_check'),
  SESSION_COOKIE_NAME: z.string().default('sc_session'),
  SESSION_SECRET: z.string().min(16).default('dev-session-secret-change-in-production'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(overrides: Partial<Record<string, string>> = {}): AppConfig {
  return envSchema.parse({ ...process.env, ...overrides });
}
