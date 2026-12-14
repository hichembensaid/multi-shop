import type { Core } from '@strapi/strapi';

export type HistoryEntry = { from?: string; status: string; at: string; [key: string]: unknown };

const ORDER = 'api::order.order';

export function toHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is HistoryEntry => Boolean(entry) && typeof entry === 'object' && typeof entry.status === 'string');
}

function toIso(value: unknown, fallback = Date.now()) {
  const time = value ? new Date(value as string).getTime() : NaN;
  return new Date(Number.isNaN(time) ? fallback : time).toISOString();
}

// L'historique commence par le premier statut de la commande, daté de sa création, sans « from ».
export function withFirstStatus(history: HistoryEntry[], status: string | null | undefined, createdAt: unknown): HistoryEntry[] {
  const first = history[0];
  if (!first) return status ? [{ status, at: toIso(createdAt) }] : [];
  if (!first.from) return history;
  const firstTime = new Date(first.at).getTime();
  const created = new Date(toIso(createdAt, firstTime)).getTime();
  const at = new Date(Number.isNaN(firstTime) ? created : Math.min(created, firstTime - 1000)).toISOString();
  return [{ status: first.from, at }, ...history];
}

export function addTransition(
  current: { orderStatus?: string | null; statusHistory?: unknown; createdAt?: unknown },
  nextStatus: string,
): HistoryEntry[] {
  const history = withFirstStatus(toHistory(current.statusHistory), current.orderStatus, current.createdAt);
  return [...history, { ...(current.orderStatus ? { from: current.orderStatus } : {}), status: nextStatus, at: new Date().toISOString() }];
}

// Donne leur premier statut daté aux commandes existantes (une seule fois par commande, sans effet ensuite).
export async function backfillOrderHistory(strapi: Core.Strapi) {
  const query = strapi.db.query(ORDER);
  const rows = await query.findMany({ select: ['id', 'orderStatus', 'statusHistory', 'createdAt'] });
  let updated = 0;
  for (const row of rows) {
    const history = toHistory(row.statusHistory);
    const next = withFirstStatus(history, row.orderStatus, row.createdAt);
    if (next.length === history.length) continue;
    await query.update({ where: { id: row.id }, data: { statusHistory: next } });
    updated += 1;
  }
  if (updated) strapi.log.info(`Backfilled the first status of ${updated} order histories.`);
}
