import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface ApiConfig {
  /** Préfixe des appels REST (ex. `/api` ou `https://api.exemple.com/api`). */
  apiUrl: string;
  /** Origine des médias quand elle diffère du site ('' = même origine). */
  mediaUrl: string;
}

export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => ({ apiUrl: environment.apiUrl, mediaUrl: environment.mediaUrl }),
});
