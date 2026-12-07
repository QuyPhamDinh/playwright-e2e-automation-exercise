import { type APIRequestContext, type APIResponse } from '@playwright/test';
import { BaseApiClient, type ApiTimingRecorder } from './BaseApiClient';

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

function isUserDetailResponse(value: unknown): value is UserDetailResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const response = value as Record<string, unknown>;
  return typeof response.responseCode === 'number' && isUserDetails(response.user);
}

function formData(account: Account): Record<string, string> {
  return { ...account };
}

function assertAccountDeleted(body: AccountResponse): void {
  if (body.responseCode !== 200 || body.message !== 'Account deleted!') {
    throw new Error(
      `Account deletion failed: responseCode ${body.responseCode}, message "${body.message}"`,
    );
  }
}

function assertAccountCreated(body: AccountResponse): void {
  if (body.responseCode !== 201 || body.message !== 'User created!') {
    throw new Error(
      `Account creation failed: responseCode ${body.responseCode}, message "${body.message}"`,
    );
  }
}

export class AccountClient extends BaseApiClient {
  constructor(request: APIRequestContext, onTiming?: ApiTimingRecorder) {
    super(request, onTiming);
  }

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
      assertAccountCreated(body);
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
      response = await this.retryRequest(async () => {
        try {
          return await this.request.post('createAccount', { form: formData(account) });
        } catch (error: unknown) {
          networkFailureOccurred = true;
          throw error;
        }
      }, 'Account creation');
    } catch (error: unknown) {
      throw new AccountCreationError(
        'Account creation request failed without a response',
        true,
        error,
      );
    }
    try {
      await this.requireStatus(response, 200, 'Account creation');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AccountCreationError(message, networkFailureOccurred, error);
    }
    try {
      return {
        body: await this.parseJson(response, 'Account creation', isAccountResponse),
        cleanupRequired: networkFailureOccurred,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AccountCreationError(
        `Account creation response could not be parsed: ${message}`,
        true,
        error,
      );
    }
  }

  async getUserDetailByEmail(email: string): Promise<UserDetailResponse> {
    return this.requestJson(
      () => this.request.get('getUserDetailByEmail', { params: { email } }),
      'User detail lookup',
      isUserDetailResponse,
    );
  }

  async verifyLogin(email: string, password: string): Promise<AccountResponse> {
    return this.requestJson(
      () =>
        this.request.post('verifyLogin', {
          form: { email, password },
        }),
      'Login verification',
      isAccountResponse,
    );
  }

  async verifyLoginWithoutEmail(password: string): Promise<AccountResponse> {
    return this.requestJson(
      () => this.request.post('verifyLogin', { form: { password } }),
      'Login verification without email',
      isAccountResponse,
    );
  }

  async deleteVerifyLogin(): Promise<AccountResponse> {
    return this.requestJson(
      () => this.request.delete('verifyLogin'),
      'Unsupported verify login deletion',
      isAccountResponse,
    );
  }

  async delete(account: Pick<Account, 'email' | 'password'>): Promise<AccountResponse> {
    const body = await this.requestJson(
      () =>
        this.request.delete('deleteAccount', {
          form: { email: account.email, password: account.password },
        }),
      'DELETE deleteAccount',
      isAccountResponse,
    );
    assertAccountDeleted(body);
    return body;
  }

  async deleteIfExists(
    account: Pick<Account, 'email' | 'password'>,
  ): Promise<'deleted' | 'not-found'> {
    const response = await this.retryRequest(
      () =>
        this.request.delete('deleteAccount', {
          form: { email: account.email, password: account.password },
        }),
      'DELETE deleteAccount',
    );
    if (response.status() === 404) {
      return 'not-found';
    }
    await this.requireStatus(response, 200, 'DELETE deleteAccount');
    const body = await this.parseJson(response, 'DELETE deleteAccount', isAccountResponse);
    if (body.responseCode === 404) {
      return 'not-found';
    }
    assertAccountDeleted(body);
    return 'deleted';
  }
}
