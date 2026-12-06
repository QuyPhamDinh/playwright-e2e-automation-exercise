import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';

export type Account = {
  name: string;
  email: string;
  password: string;
  title: 'Mr' | 'Mrs' | 'Miss';
  birth_date: string;
  birth_month: string;
  birth_year: string;
  firstname: string;
  lastname: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  zipcode: string;
  state: string;
  city: string;
  mobile_number: string;
};

export type AccountResponse = {
  responseCode: number;
  message: string;
};

export type UserDetails = {
  id: number;
  name: string;
  email: string;
  title: string;
  birth_day: string;
  birth_month: string;
  birth_year: string;
  first_name: string;
  last_name: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  state: string;
  city: string;
  zipcode: string;
};

export type UserDetailResponse = {
  responseCode: number;
  user: UserDetails;
};

function isAccountResponse(value: unknown): value is AccountResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).responseCode === 'number' &&
    typeof (value as Record<string, unknown>).message === 'string'
  );
}

function isUserDetails(value: unknown): value is UserDetails {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'number' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    typeof user.title === 'string' &&
    typeof user.birth_day === 'string' &&
    typeof user.birth_month === 'string' &&
    typeof user.birth_year === 'string' &&
    typeof user.first_name === 'string' &&
    typeof user.last_name === 'string' &&
    typeof user.company === 'string' &&
    typeof user.address1 === 'string' &&
    typeof user.address2 === 'string' &&
    typeof user.country === 'string' &&
    typeof user.state === 'string' &&
    typeof user.city === 'string' &&
    typeof user.zipcode === 'string'
  );
}

function formData(account: Account): Record<string, string> {
  return { ...account };
}

const TRANSIENT_STATUSES = new Set([429, 502, 503, 504]);

async function withRetry(
  send: () => Promise<APIResponse>,
  operation: string,
  maxAttempts = 3,
): Promise<APIResponse> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await send();
      if (!TRANSIENT_STATUSES.has(response.status()) || attempt === maxAttempts) {
        return response;
      }
      console.warn(
        `${operation} returned HTTP ${response.status()} (attempt ${attempt}/${maxAttempts}); retrying...`,
      );
    } catch (error: unknown) {
      lastError = error;
      if (attempt === maxAttempts) {
        throw error;
      }
      console.warn(
        `${operation} threw network error (attempt ${attempt}/${maxAttempts}); retrying...`,
      );
    }

    const backoffMs = 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
  }

  throw lastError instanceof Error ? lastError : new Error(`${operation} failed`);
}

async function readResponse(response: APIResponse): Promise<AccountResponse> {
  const body: unknown = await response.json();
  if (!isAccountResponse(body)) {
    throw new Error(`Automation Exercise returned an invalid account response (HTTP ${response.status()})`);
  }
  return body;
}

async function readUserDetailResponse(response: APIResponse): Promise<UserDetailResponse> {
  const body: unknown = await response.json();
  if (
    typeof body !== 'object' ||
    body === null ||
    typeof (body as Record<string, unknown>).responseCode !== 'number' ||
    !isUserDetails((body as Record<string, unknown>).user)
  ) {
    throw new Error(
      `Automation Exercise returned an invalid user detail response (HTTP ${response.status()})`,
    );
  }
  return body as UserDetailResponse;
}

export class AccountClient {
  constructor(private readonly request: APIRequestContext) {}

  async create(account: Account): Promise<AccountResponse> {
    const body = await this.createAttempt(account);
    expect(body.responseCode, 'account creation application response code').toBe(201);
    expect(body.message, 'account creation message').toBe('User created!');
    return body;
  }

  async createAttempt(account: Account): Promise<AccountResponse> {
    const response = await withRetry(
      () => this.request.post('createAccount', { form: formData(account) }),
      'POST createAccount',
    );
    if (response.status() !== 200) {
      throw new Error(
        `account creation failed with HTTP ${response.status()}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    return readResponse(response);
  }

  async getUserDetailByEmail(email: string): Promise<UserDetailResponse> {
    const response = await withRetry(
      () => this.request.get('getUserDetailByEmail', { params: { email } }),
      'GET getUserDetailByEmail',
    );
    if (response.status() !== 200) {
      throw new Error(
        `user detail lookup failed with HTTP ${response.status()}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    return readUserDetailResponse(response);
  }

  async verifyLogin(email: string, password: string): Promise<AccountResponse> {
    const response = await withRetry(
      () =>
        this.request.post('verifyLogin', {
          form: { email, password },
        }),
      'POST verifyLogin',
    );
    if (response.status() !== 200) {
      throw new Error(
        `login verification failed with HTTP ${response.status()}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    return readResponse(response);
  }

  async verifyLoginWithoutEmail(password: string): Promise<AccountResponse> {
    const response = await withRetry(
      () => this.request.post('verifyLogin', { form: { password } }),
      'POST verifyLogin',
    );
    if (response.status() !== 200) {
      throw new Error(
        `login verification failed with HTTP ${response.status()}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    return readResponse(response);
  }

  async deleteVerifyLogin(): Promise<AccountResponse> {
    const response = await this.request.delete('verifyLogin');
    expect(response.status(), 'unsupported verify login HTTP status').toBe(200);
    return readResponse(response);
  }

  async delete(account: Pick<Account, 'email' | 'password'>): Promise<AccountResponse> {
    const response = await withRetry(
      () =>
        this.request.delete('deleteAccount', {
          form: { email: account.email, password: account.password },
        }),
      'DELETE deleteAccount',
    );
    expect(response.status(), 'account deletion HTTP status').toBe(200);
    const body = await readResponse(response);
    expect(body.responseCode, 'account deletion application response code').toBe(200);
    expect(body.message, 'account deletion message').toBe('Account deleted!');
    return body;
  }

  async deleteIfExists(account: Pick<Account, 'email' | 'password'>): Promise<'deleted' | 'not-found'> {
    const response = await withRetry(
      () =>
        this.request.delete('deleteAccount', {
          form: { email: account.email, password: account.password },
        }),
      'DELETE deleteAccount',
    );
    if (response.status() === 404) {
      return 'not-found';
    }
    expect(response.status(), 'account deletion HTTP status').toBe(200);
    const body = await readResponse(response);
    if (body.responseCode === 404) {
      return 'not-found';
    }
    expect(body.responseCode, 'account deletion application response code').toBe(200);
    expect(body.message, 'account deletion message').toBe('Account deleted!');
    return 'deleted';
  }
}
