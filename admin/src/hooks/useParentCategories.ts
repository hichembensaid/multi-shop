import { useEffect, useState } from 'react';
import { getEntries, getEntriesPaged, type Entry } from '../api';
import { messageOf } from '../utils';
import { categoryParentId } from '../components/resourceUtils';

export function useParentCategories(enabled: boolean, rootsOnly = false) {
  const [categories, setCategories] = useState<Entry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) {
      setCategories([]);
      setError('');
      return;
    }

    const request = rootsOnly
      ? getEntriesPaged('categories', { pageSize: 100, parent: 'root' })
      : getEntries('categories');
    request
      .then((result) => {
        const entries = 'data' in result ? result.data : result;
        const roots = entries.filter((entry) => !categoryParentId(entry));
        setCategories(rootsOnly
          ? Array.from(new Map(roots.map((entry) => [String(entry.documentId ?? entry.id), entry])).values())
          : entries);
      })
      .catch((loadError) => setError(messageOf(loadError)));
  }, [enabled, rootsOnly]);

  return { categories, error };
}
