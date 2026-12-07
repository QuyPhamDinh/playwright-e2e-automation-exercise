import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Automation Exercise targets by default; override with environment variables. */
const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export const env = {
  uiBaseUrl: process.env.UI_BASE_URL ?? 'https://automationexercise.com',
  apiBaseUrl: process.env.API_BASE_URL ?? 'https://automationexercise.com/api/',
};
