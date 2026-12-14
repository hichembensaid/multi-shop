import { useCallback, useEffect, useState } from 'react';
import { getEntriesPaged, type Entry, type Pagination, type ResourceKey } from '../api';
import { messageOf } from '../utils';

export function useResourceEntries(
  resource: ResourceKey,
  options: { page?: number; pageSize?: number; search?: string; status?: string; parent?: string } = {},
) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [error, setError] = useState('');
  const page = options.page ?? 1;
  const pageSize = options.pageSize ?? 10;
  const search = options.search ?? '';
  const status = options.status ?? 'all';
  const parent = options.parent ?? 'all';

  const refresh = useCallback(async () => {
    const result = await getEntriesPaged(resource, { page, pageSize, search, status, parent });
    setEntries(result.data);
    setPagination(result.pagination);
  }, [resource, page, pageSize, search, status, parent]);

  useEffect(() => {
    setEntries(null);
    setPagination(null);
    setError('');
    getEntriesPaged(resource, { page, pageSize, search, status, parent })
      .then((result) => {
        setEntries(result.data);
        setPagination(result.pagination);
      })
      .catch((loadError) => setError(messageOf(loadError)));
  }, [resource, page, pageSize, search, status, parent]);

  return { entries, pagination, error, setError, refresh };
}
