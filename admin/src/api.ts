import { ApiError } from './apiError';
import type { HomeMedia, HomeResponse } from './homeTypes';
import type { PageBlockDefinition } from './components/pageBuilder/types';

const API_URL = import.meta.env.VITE_API_URL ?? '';
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export type AdminUser = { id: number; username: string; email: string; userType?: string };
export type ShopOption = { id: number; name: string; slug: string; tenant: string };

const SHOP_KEY = 'admin.shopSlug';
let selectedShop: string | null = sessionStorage.getItem(SHOP_KEY);
export const getSelectedShop = () => selectedShop;
export function setSelectedShop(slug: string | null) {
  selectedShop = slug || null;
  if (selectedShop) sessionStorage.setItem(SHOP_KEY, selectedShop); else sessionStorage.removeItem(SHOP_KEY);
}
export async function getShops() {
  return (await request<{ data: ShopOption[] }>('/manage/shops')).data;
}
export type ShopStatus = 'pending' | 'active' | 'suspended' | 'archived';
export type ShopPlan = 'free' | 'standard' | 'premium';
export type ShopStats = {
  products: number; categories: number; orders: number; pages: number; blogs: number; messages: number;
  bookings: number; files: number; filesSizeKb: number;
};
export type ManagedShop = ShopOption & {
  domain: string | null; subdomain: string | null; shopStatus: ShopStatus; plan: ShopPlan; isDefault: boolean;
  createdAt: string; owner: { id: number; username: string; email: string } | null; stats?: ShopStats;
};
export type ManagedUser = {
  id: number; username: string; email: string; userType: 'admin' | 'shop'; blocked: boolean; confirmed: boolean;
  createdAt: string; shop: { id: number; name: string; slug: string } | null;
};
const jsonBody = (data: Record<string, unknown>) => JSON.stringify({ data });
export async function getManagedShops() {
  return (await request<{ data: ManagedShop[] }>('/manage/shops')).data;
}
export async function createShop(data: Record<string, unknown>) {
  return (await request<{ data: ManagedShop }>('/manage/shops', { method: 'POST', body: jsonBody(data) })).data;
}
export async function updateShop(id: number, data: Record<string, unknown>) {
  return (await request<{ data: ManagedShop }>(`/manage/shops/${id}`, { method: 'PUT', body: jsonBody(data) })).data;
}
export async function deleteShop(id: number, data: { confirm: string; deleteOwner: boolean }) {
  return (await request<{ data: { documents: number; files: number; folders: number; ownerDeleted: boolean } }>(
    `/manage/shops/${id}/delete`, { method: 'POST', body: jsonBody(data) },
  )).data;
}
export type SiteImportReport = {
  applied: boolean; errors: string[]; warnings: string[]; styles: Record<string, string>;
  summary: { styles: string[]; products: number; categories: number; blogs: number; pages: number; images: number };
};
export type SiteBackup = { name: string; label: string; createdAt: string; counts: { products: number; categories: number; blogs: number; pages: number } };
export async function downloadSiteBundle(id: number) {
  return request(`/manage/shops/${id}/site-export`, { headers: { Accept: 'application/zip' } }, 'blob');
}
export async function importSiteBundle(id: number, file: File, apply: boolean) {
  const body = new FormData();
  body.append('file', file);
  body.append('apply', String(apply));
  return (await request<{ data: SiteImportReport }>(`/manage/shops/${id}/site-import`, { method: 'POST', body })).data;
}
export async function getSiteBackups(id: number) {
  return (await request<{ data: SiteBackup[] }>(`/manage/shops/${id}/site-backups`)).data;
}
export async function restoreSiteBackup(id: number, name: string) {
  return (await request<{ data: SiteBackup }>(`/manage/shops/${id}/site-restore`, { method: 'POST', body: JSON.stringify({ name }) })).data;
}
export async function getManagedUsers() {
  return (await request<{ data: ManagedUser[] }>('/manage/users')).data;
}
export async function createUser(data: Record<string, unknown>) {
  return (await request<{ data: ManagedUser }>('/manage/users', { method: 'POST', body: jsonBody(data) })).data;
}
export async function updateUser(id: number, data: Record<string, unknown>) {
  return (await request<{ data: ManagedUser }>(`/manage/users/${id}`, { method: 'PUT', body: jsonBody(data) })).data;
}
export type Entry = {
  id: number; documentId?: string; title?: string; name?: string; slug?: string;
  priceCents?: number; originalPriceCents?: number; subtotalCents?: number; totalCents?: number;
  stockStatus?: string; image?: string; images?: unknown; tags?: unknown;
  createdAt?: string; updatedAt?: string; externalId?: string; orderStatus?: string;
  paymentMethod?: unknown; paymentStatus?: unknown; customer?: unknown; shipping?: unknown;
  items?: unknown; statusHistory?: unknown; categories?: unknown; parent?: unknown;
  fiscalId?: string | null; cin?: string | null;
  isActive?: boolean; sortOrder?: unknown; metaTitle?: unknown; metaDescription?: unknown;
  [key: string]: unknown;
};
export type ResourceKey = 'products' | 'categories' | 'orders' | 'blogs' | 'blog-categories' | 'pages';
export const resources: Record<ResourceKey, { label: string; singular: string }> = {
  products: { label: 'Produits', singular: 'produit' },
  categories: { label: 'Catégories', singular: 'catégorie' },
  orders: { label: 'Commandes', singular: 'commande' },
  blogs: { label: 'Articles de blog', singular: 'article' },
  'blog-categories': { label: 'Catégories de blog', singular: 'catégorie de blog' },
  pages: { label: 'Pages', singular: 'page' },
};
const readResourcePath = (resource: ResourceKey) => resource === 'pages' ? 'manage/pages' : resource;
export type Pagination = { page: number; pageSize: number; pageCount: number; total: number };
export type PagedEntries = { data: Entry[]; pagination: Pagination };
export type ContactMessage = {
  id: number; documentId: string; name: string; email: string;
  topic: string; url: string | null; message: string; isRead: boolean; createdAt: string;
};

export async function getMessages(page: number) {
  const params = new URLSearchParams({
    'pagination[page]': String(page), 'pagination[pageSize]': '10',
    'sort[0]': 'createdAt:desc', 'sort[1]': 'id:desc',
  });
  return request<{ data: ContactMessage[]; meta: { pagination: Pagination } }>(`/messages?${params}`);
}

export async function readMessage(documentId: string) {
  const path = `/messages/${encodeURIComponent(documentId)}`;
  const response = await request<{ data: ContactMessage }>(path);
  if (response.data.isRead) return response.data;
  const updated = await request<{ data: ContactMessage }>(`${path}/read`, { method: 'PUT' });
  return updated.data;
}

export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';
export type Booking = {
  id: number; documentId: string; lastName: string; firstName: string; phone: string; email: string | null;
  reason: string | null; date: string; startTime: string; endTime: string; status: BookingStatus; editState?: 'initial' | 'edited' | null; createdAt: string;
};
export type BookingSchedule = { weekday: number; startTime: string; endTime: string; capacity: number };
export type BookingConfig = {
  enabled: boolean; slotDuration: number; autoConfirm: boolean; timezone: string; maxAdvanceDays: number;
  schedules: BookingSchedule[];
};
export type BookingSlot = {
  startTime: string; endTime: string; capacity: number; booked: number; pending: number; available: boolean;
  reason: 'closed' | 'past' | 'too_far' | 'full' | null; bookings: Booking[];
};
export type BookingDay = { date: string; status: string; availableSlots: number; slots: BookingSlot[] };

export function getBookings(page: number, status: BookingStatus | '') {
  const params = new URLSearchParams({ 'pagination[page]': String(page), 'pagination[pageSize]': '10' });
  if (status) params.set('filters[status][$eq]', status);
  return request<{ data: Booking[]; meta: { pagination: Pagination } }>(`/bookings?${params}`);
}
export async function changeBookingStatus(documentId: string, action: 'confirm' | 'reject' | 'cancel') {
  return (await request<{ data: Booking }>(`/bookings/${encodeURIComponent(documentId)}/${action}`, { method: 'PUT' })).data;
}
export async function updateBooking(documentId: string, data: { date: string; startTime: string; status: BookingStatus }) {
  return (await request<{ data: Booking }>(`/bookings/${encodeURIComponent(documentId)}`, { method: 'PUT', body: JSON.stringify({ data }) })).data;
}
export async function getBookingConfig() {
  return (await request<{ data: BookingConfig }>('/bookings/config')).data;
}
export async function saveBookingConfig(config: BookingConfig) {
  return (await request<{ data: BookingConfig }>('/bookings/config', { method: 'PUT', body: JSON.stringify({ data: config }) })).data;
}
export async function getBookingSlots(from: string, to: string) {
  return (await request<{ data: { days: BookingDay[] } }>(`/bookings/slots?${new URLSearchParams({ from, to })}`)).data.days;
}

export function getToken() { return accessToken; }
export function clearToken() { accessToken = null; }

async function readApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  return new ApiError(response.status, body?.error?.message ?? `Erreur API (${response.status})`, body?.error?.code);
}

async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST', credentials: 'include', headers: { Accept: 'application/json' },
    }).then(async (response) => {
      if (!response.ok) throw await readApiError(response);
      const body = await response.json() as { jwt: string }; accessToken = body.jwt; return body.jwt;
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

async function request(path: string, init: RequestInit, responseType: 'empty'): Promise<void>;
async function request(path: string, init: RequestInit, responseType: 'blob'): Promise<Blob>;
async function request<T>(path: string, init?: RequestInit): Promise<T>;
async function request<T>(path: string, init: RequestInit = {}, responseType?: 'empty' | 'blob'): Promise<T | Blob | void> {
  async function execute() {
    const token = getToken();
    return fetch(`${API_URL}/api${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(selectedShop ? { 'X-Shop-Slug': selectedShop } : {}),
        ...init.headers,
      },
    });
  }

  let response = await execute();
  if (response.status === 401 && path !== '/auth/local' && path !== '/auth/refresh') {
    try { accessToken = await refreshAccessToken(); response = await execute(); }
    catch { clearToken(); throw await readApiError(response); }
  }
  if (!response.ok) { if (response.status === 401) clearToken(); throw await readApiError(response); }
  if (responseType === 'empty') return;
  if (responseType === 'blob') return response.blob();
  return response.json() as Promise<T>;
}

export async function login(identifier: string, password: string) {
  const response = await request<{ jwt: string; user: AdminUser }>('/auth/local', {
    method: 'POST', credentials: 'include', body: JSON.stringify({ identifier, password }),
  });
  accessToken = response.jwt;
  return response.user;
}

export async function logout() {
  await request('/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
  clearToken();
}

export async function getCurrentUser() {
  // Le jeton d'accès n'est gardé qu'en mémoire : après un rafraîchissement de page, on le
  // redemande avec le cookie de session (sans jeton, Strapi répond 403 et non 401).
  if (!accessToken) await refreshAccessToken();
  return request<AdminUser>('/users/me');
}

export async function getEntriesPaged(resource: ResourceKey, options: { page?: number; pageSize?: number; search?: string; status?: string; parent?: string } = {}): Promise<PagedEntries> {
  const page = options.page ?? 1;
  const pageSize = options.pageSize ?? 10;
  const params = new URLSearchParams({
    'pagination[page]': String(page), 'pagination[pageSize]': String(pageSize),
    sort: 'createdAt:desc',
  });
  if (options.search?.trim()) params.set('_q', options.search.trim());
  if (resource === 'orders' && options.status && options.status !== 'all') params.set('filters[orderStatus][$eq]', options.status);
  if (options.parent && options.parent !== 'all') {
    if (resource === 'categories' && options.parent === 'root') params.set('categoryRoot', 'true');
    else params.set(resource === 'products' || resource === 'blogs' ? 'categoryDocumentId' : 'parentDocumentId', options.parent);
  }
  if (resource === 'products') params.set('populate[categories][populate][0]', 'parent');
  if (resource === 'categories') params.set('populate[parent]', 'true');
  if (resource === 'blogs') params.set('populate[category]', 'true');
  const response = await request<{ data: Entry[]; meta: { pagination: Pagination } }>(`/${readResourcePath(resource)}?${params}`);
  return { data: response.data, pagination: response.meta.pagination };
}

export async function getPageBlocks() {
  return (await request<{ data: PageBlockDefinition[] }>('/manage/page-blocks')).data;
}

export async function getEntries(resource: ResourceKey) {
  const result = await getEntriesPaged(resource, { pageSize: 100 });
  return result.data;
}

export async function uploadImages(files: File[], folder?: 'category' | 'product' | 'blog' | 'setting' | 'home' | 'page'): Promise<string[]> {
  const body = new FormData();
  for (const file of files) body.append('files', file);
  const uploaded = await request<{ url: string }[]>(folder ? `/upload?mediaFolder=${folder}` : '/upload', { method: 'POST', body });
  if (!Array.isArray(uploaded) || uploaded.length !== files.length || uploaded.some((file) => !file || typeof file.url !== 'string' || !file.url)) {
    throw new ApiError(500, 'Réponse d’upload invalide : vérifiez les fichiers dans la médiathèque Strapi avant de réessayer.');
  }
  return uploaded.map((file) => file.url);
}

export type MediaItem = {
  id: number; name: string; url: string; mime: string; size: number;
  width: number | null; height: number | null; createdAt: string;
};
export async function getMedia(page: number, search: string) {
  const params = new URLSearchParams({ page: String(page), pageSize: '24' });
  if (search.trim()) params.set('search', search.trim());
  return request<{ data: MediaItem[]; meta: { pagination: Pagination } }>(`/manage/media?${params}`);
}
export async function uploadMedia(files: File[]) {
  const body = new FormData();
  for (const file of files) body.append('files', file);
  await request<unknown>('/upload?mediaFolder=media', { method: 'POST', body });
}
export async function deleteMedia(id: number) {
  await request(`/manage/media/${id}`, { method: 'DELETE' }, 'empty');
}

export async function createEntry(resource: ResourceKey, data: Record<string, unknown>) {
  return request<{ data: Entry }>(`/${resource}`, { method: 'POST', body: JSON.stringify({ data }) });
}
export async function getEntry(resource: ResourceKey, entry: Entry) {
  const identifier = entry.documentId ?? entry.id;
  return request<{ data: Entry }>(`/${readResourcePath(resource)}/${encodeURIComponent(String(identifier))}?populate[parent]=true`);
}

export async function updateEntry(resource: ResourceKey, entry: Entry, data: Record<string, unknown>) {
  const identifier = entry.documentId ?? entry.id;
  return request<{ data: Entry }>(`/${resource}/${encodeURIComponent(String(identifier))}`, { method: 'PUT', body: JSON.stringify({ data }) });
}
export async function duplicateProduct(entry: Entry, data: { title: string; slug: string }) {
  const identifier = entry.documentId ?? entry.id;
  return request<{ data: Entry }>(`/products/${encodeURIComponent(String(identifier))}/duplicate`, { method: 'POST', body: JSON.stringify({ data }) });
}
export async function deleteEntry(resource: ResourceKey, entry: Entry) {
  const identifier = entry.documentId ?? entry.id;
  await request(`/${resource}/${encodeURIComponent(String(identifier))}`, { method: 'DELETE' }, 'empty');
}

export type Settings = Record<string, unknown> & { documentId?: string };
export async function getSettings() {
  return (await request<{ data: Settings }>('/setting')).data;
}
export async function updateSettings(data: Record<string, unknown>) {
  return (await request<{ data: Settings }>('/setting', { method: 'PUT', body: JSON.stringify({ data }) })).data;
}
export type NavZoneKey = 'desktop-nav' | 'footer-nav' | 'sidenav' | 'footer-bottom';
export type NavSystemKey = 'home' | 'catalog' | 'blog' | 'booking' | 'contact';
export type NavItem = { type: 'page'; page: string } | { type: 'system'; key: NavSystemKey };
export type NavConfig = Partial<Record<NavZoneKey, NavItem[]>>;
export async function getNavigation() {
  return (await request<{ data: NavConfig }>('/manage/navigation')).data;
}
export async function saveNavigation(data: NavConfig) {
  return (await request<{ data: NavConfig }>('/manage/navigation', { method: 'PUT', body: JSON.stringify({ data }) })).data;
}
export type AnnouncementConfig = { enabled: boolean; message: string; linkLabel: string; linkUrl: string; tone: 'info' | 'promo' | 'alert'; dismissible: boolean };
export type LayoutConfig = { announcement?: AnnouncementConfig };
export async function getLayout() {
  return (await request<{ data: LayoutConfig }>('/manage/layout')).data;
}
export async function getShopSlug() {
  return (await request<{ shop?: { slug?: string } }>('/manage/layout')).shop?.slug ?? null;
}
export async function saveLayout(data: LayoutConfig) {
  return (await request<{ data: LayoutConfig }>('/manage/layout', { method: 'PUT', body: JSON.stringify({ data }) })).data;
}
export type SitemapUrl = { path: string; lastmod?: string; changefreq: string; priority: string };
export async function getSitemapUrls() {
  return (await request<{ data: SitemapUrl[] }>('/seo/sitemap-urls')).data;
}

export async function getOverview() {
  const [products, categories, firstOrders] = await Promise.all([
    getEntriesPaged('products', { pageSize: 1 }),
    getEntriesPaged('categories', { pageSize: 1 }),
    getEntriesPaged('orders', { pageSize: 100 }),
  ]);
  const orders = [...firstOrders.data];
  for (let page = 2; page <= firstOrders.pagination.pageCount; page += 1) {
    orders.push(...(await getEntriesPaged('orders', { page, pageSize: 100 })).data);
  }
  return { products: products.pagination.total, categories: categories.pagination.total, orders };
}

export function getHome() {
  return request<HomeResponse>('/manage/home');
}

export function saveHome(data: Record<string, unknown>) {
  return request<HomeResponse>('/manage/home', { method: 'PUT', body: JSON.stringify({ data }) });
}

export function publishHome() {
  return request<HomeResponse>('/manage/home/publish', { method: 'POST', body: JSON.stringify({}) });
}

export async function uploadHomeImage(file: File): Promise<HomeMedia> {
  const body = new FormData();
  body.append('files', file);
  const uploaded = await request<HomeMedia[]>('/upload?mediaFolder=home', { method: 'POST', body });
  const image = Array.isArray(uploaded) ? uploaded[0] : undefined;
  if (!Array.isArray(uploaded) || uploaded.length !== 1 || !image || !Number.isInteger(image.id) || image.id < 1
    || !image.url || !Number.isInteger(image.width) || image.width < 1 || !Number.isInteger(image.height) || image.height < 1)
    throw new ApiError(500, 'Réponse d’upload invalide. Vérifiez la médiathèque Strapi avant de réessayer.');
  return image;
}