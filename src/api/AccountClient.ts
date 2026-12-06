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

export class AccountCreationError extends Error {
  constructor(
    message: string,
    readonly cleanupRequired: boolean,
    cause?: unknown,
  ) {
    super(message);
    this.name = 'AccountCreationError';
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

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
      const body = (await response.text()).slice(0, 200);
      console.warn(
        `${operation} returned HTTP ${response.status()} (attempt ${attempt}/${maxAttempts}); ` +
          `body: ${body}; retrying...`,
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

async function request200(
  send: () => Promise<APIResponse>,
  operation: string,
): Promise<APIResponse> {
  const response = await withRetry(send, operation);
  return expectStatus200(response, operation);
}

async function expectStatus200(response: APIResponse, operation: string): Promise<APIResponse> {
  if (response.status() !== 200) {
    const body = (await response.text()).slice(0, 200);
    console.error(`${operation} failed with HTTP ${response.status()}: ${body}`);
    throw new Error(
      `${operation} failed with HTTP ${response.status()}: ${body}`,
    );
  }
  return response;
}

export class AccountClient {
  constructor(private readonly request: APIRequestContext) {}

  async create(account: Account): Promise<AccountResponse> {
    let result: { body: AccountResponse; cleanupRequired: boolean };
    try {
      result = await this.createAttemptWithState(account);
    } catch (error: unknown) {
      if (error instanceof AccountCreationError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new AccountCreationError(`Account creation failed: ${message}`, true, error);
    }

    const { body, cleanupRequired } = result;
    try {
      expect(body.responseCode, 'account creation application response code').toBe(201);
      expect(body.message, 'account creation message').toBe('User created!');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AccountCreationError(
        `Account creation response was unsuccessful: ${message}`,
        cleanupRequired || body.responseCode !== 400,
        error,
      );
    }
    return body;
  }

  async createAttempt(account: Account): Promise<AccountResponse> {
    return (await this.createAttemptWithState(account)).body;
  }

  private async createAttemptWithState(
    account: Account,
  ): Promise<{ body: AccountResponse; cleanupRequired: boolean }> {
    let networkFailureOccurred = false;
    let response: APIResponse;
    try {
      response = await withRetry(
        async () => {
          try {
            return await this.request.post('createAccount', { form: formData(account) });
          } catch (error: unknown) {
            networkFailureOccurred = true;
            throw error;
          }
        },
        'Account creation',
      );
    } catch (error: unknown) {
      throw new AccountCreationError('Account creation request failed without a response', true, error);
    }
    if (response.status() !== 200) {
      const body = (await response.text()).slice(0, 200);
      const message = `Account creation failed with HTTP ${response.status()}: ${body}`;
      console.error(message);
      throw new AccountCreationError(message, networkFailureOccurred);
    }
    try {
      return {
        body: await readResponse(response),
        cleanupRequired: networkFailureOccurred,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AccountCreationError(`Account creation response could not be parsed: ${message}`, true, error);
    }
  }

  async getUserDetailByEmail(email: string): Promise<UserDetailResponse> {
    const response = await request200(
      () => this.request.get('getUserDetailByEmail', { params: { email } }),
      'User detail lookup',
    );
    return readUserDetailResponse(response);
  }

  async verifyLogin(email: string, password: string): Promise<AccountResponse> {
    const response = await request200(
      () =>
        this.request.post('verifyLogin', {
          form: { email, password },
        }),
      'Login verification',
    );
    return readResponse(response);
  }

  async verifyLoginWithoutEmail(password: string): Promise<AccountResponse> {
    const response = await request200(
      () => this.request.post('verifyLogin', { form: { password } }),
      'Login verification without email',
    );
    return readResponse(response);
  }

  async deleteVerifyLogin(): Promise<AccountResponse> {
    const response = await request200(
      () => this.request.delete('verifyLogin'),
      'Unsupported verify login deletion',
    );
    return readResponse(response);
  }

  async delete(account: Pick<Account, 'email' | 'password'>): Promise<AccountResponse> {
    const response = await request200(
      () =>
        this.request.delete('deleteAccount', {
          form: { email: account.email, password: account.password },
        }),
      'DELETE deleteAccount',
    );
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
    await expectStatus200(response, 'DELETE deleteAccount');
    const body = await readResponse(response);
    if (body.responseCode === 404) {
      return 'not-found';
    }
    expect(body.responseCode, 'account deletion application response code').toBe(200);
    expect(body.message, 'account deletion message').toBe('Account deleted!');
    return 'deleted';
  }
}
