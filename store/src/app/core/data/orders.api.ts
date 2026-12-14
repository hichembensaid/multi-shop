import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import type { CartItem, OrderDetails } from '../cart.service';
import { ApiError } from '../api/api-error';
import { StrapiClient } from '../api/strapi-client';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly client = inject(StrapiClient);

  place(requestId: string, details: OrderDetails, items: CartItem[]) {
    return this.client.post<{ id: string; createdAt: string; total: number }>('storefront/orders', {
      requestId, ...details, terms: true,
      items: items.map(({ id, quantity, price }) => ({ id, quantity, price })),
    }).pipe(map((receipt) => {
      if (!receipt || typeof receipt.id !== 'string' || !receipt.id.startsWith('CMD-')
        || typeof receipt.createdAt !== 'string' || !Number.isFinite(Date.parse(receipt.createdAt))
        || !Number.isSafeInteger(receipt.total) || receipt.total < 0) {
        throw new ApiError('server', 502, 'La confirmation du serveur est invalide. Reessayez avec le meme panier.');
      }
      return receipt;
    }));
  }
}
