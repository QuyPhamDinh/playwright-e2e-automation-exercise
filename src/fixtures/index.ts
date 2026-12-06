import { mergeTests } from '@playwright/test';
import { apiFixtures } from './apiFixtures';
import { authFixtures } from './authFixtures';
import { pageFixtures } from './pageFixtures';

export const test = mergeTests(apiFixtures, pageFixtures);
export const authenticatedTest = authFixtures;
export { expect } from '@playwright/test';
