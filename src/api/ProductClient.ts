import { type APIRequestContext } from '@playwright/test';
import { BaseApiClient, type ApiTimingRecorder } from './BaseApiClient';

export type ProductSummary = {
  id: number;
  name: string;
  price: string;
};

type ProductsResponse = {
  responseCode: number;
  products: ProductSummary[];
};

function isProductSummary(value: unknown): value is ProductSummary {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const product = value as Record<string, unknown>;
  return (
    typeof product.id === 'number' &&
    typeof product.name === 'string' &&
    typeof product.price === 'string'
  );
}

function isProductsResponse(value: unknown): value is ProductsResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const response = value as Record<string, unknown>;
  return (
    typeof response.responseCode === 'number' &&
    Array.isArray(response.products) &&
    response.products.every(isProductSummary)
  );
}

export class ProductClient extends BaseApiClient {
  constructor(request: APIRequestContext, onTiming?: ApiTimingRecorder) {
    super(request, onTiming);
  }

  async getProducts(): Promise<ProductSummary[]> {
    const response = await this.requestJson(
      () => this.request.get('productsList'),
      'Product list lookup',
      isProductsResponse,
    );
    if (response.responseCode !== 200) {
      throw new Error(`Product list lookup returned responseCode ${response.responseCode}`);
    }
    return response.products;
  }
}
