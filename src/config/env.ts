import { existsSync } from 'node:fs';

/** Automation Exercise targets by default; override with environment variables. */
const envFile = `${process.cwd()}/.env`;
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export const env = {
  uiBaseUrl: process.env.UI_BASE_URL ?? 'https://automationexercise.com',
  apiBaseUrl: process.env.API_BASE_URL ?? 'https://automationexercise.com/api/',
};
