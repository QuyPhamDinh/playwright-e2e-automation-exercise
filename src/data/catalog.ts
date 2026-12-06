export type CatalogProduct = Readonly<{
  id: number;
  name: string;
  price: number;
}>;

export const catalog = {
  blueTop: { id: 1, name: 'Blue Top', price: 500 },
  menTshirt: { id: 2, name: 'Men Tshirt', price: 400 },
} as const satisfies Record<string, CatalogProduct>;

export function formatPrice(price: number): string {
  return `Rs. ${price}`;
}
