import type { APIRequestContext, APIResponse } from '@playwright/test';

const TRANSIENT_STATUSES = new Set([429, 502, 503, 504]);

export type JsonGuard<T> = (value: unknown) => value is T;

export type ApiTiming = {
  operation: string;
  status: number | 'network-error';
  durationMs: number;
  attempt: number;
};

export type ApiTimingRecorder = (timing: ApiTiming) => void;

export abstract class BaseApiClient {
  constructor(
    protected readonly request: APIRequestContext,
    private readonly onTiming?: ApiTimingRecorder,
  ) {}

  protected async retryRequest(
    send: () => Promise<APIResponse>,
    operation: string,
    onNetworkError?: (error: unknown) => void,
    maxAttempts = 3,
  ): Promise<APIResponse> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const startedAt = performance.now();
      let response: APIResponse;
      try {
        response = await send();
      } catch (error: unknown) {
        this.onTiming?.({
          operation,
          status: 'network-error',
          durationMs: Math.round(performance.now() - startedAt),
          attempt,
        });
        onNetworkError?.(error);
        if (attempt === maxAttempts) {
          throw error;
        }
        console.warn(
          `${operation} threw a network error (attempt ${attempt}/${maxAttempts}); retrying...`,
        );
        await this.waitBeforeRetry(attempt);
        continue;
      }

      this.onTiming?.({
        operation,
        status: response.status(),
        durationMs: Math.round(performance.now() - startedAt),
        attempt,
      });

      if (!TRANSIENT_STATUSES.has(response.status()) || attempt === maxAttempts) {
        return response;
      }
      const body = (await response.text()).slice(0, 200);
      console.warn(
        `${operation} returned HTTP ${response.status()} (attempt ${attempt}/${maxAttempts}); ` +
          `body: ${body}; retrying...`,
      );
      await this.waitBeforeRetry(attempt);
    }

    throw new Error(`${operation} failed after ${maxAttempts} attempts`);
  }

  private async waitBeforeRetry(attempt: number): Promise<void> {
    const backoffMs = 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
  }

  protected async requireStatus(
    response: APIResponse,
    expectedStatus: number,
    operation: string,
  ): Promise<void> {
    if (response.status() !== expectedStatus) {
      const body = (await response.text()).slice(0, 200);
      const message = `${operation} failed with HTTP ${response.status()}: ${body}`;
      console.error(message);
      throw new Error(message);
    }
  }

  protected async parseJson<T>(
    response: APIResponse,
    operation: string,
    isPayload: JsonGuard<T>,
  ): Promise<T> {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error: unknown) {
      const body = (await response.text()).slice(0, 200);
      const message = `${operation} returned invalid JSON (HTTP ${response.status()}): ${body}`;
      console.error(message);
      throw new Error(message, { cause: error });
    }

    if (!isPayload(payload)) {
      const body = (await response.text()).slice(0, 200);
      const message = `${operation} returned an invalid response (HTTP ${response.status()}): ${body}`;
      console.error(message);
      throw new Error(message);
    }
    return payload;
  }

  protected async requestJson<T>(
    send: () => Promise<APIResponse>,
    operation: string,
    isPayload: JsonGuard<T>,
    expectedStatus = 200,
    onNetworkError?: (error: unknown) => void,
  ): Promise<T> {
    const response = await this.retryRequest(send, operation, onNetworkError);
    await this.requireStatus(response, expectedStatus, operation);
    return this.parseJson(response, operation, isPayload);
  }
}
