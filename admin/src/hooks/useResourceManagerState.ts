import { useState } from 'react';
import type { Entry } from '../api';

export function useResourceManagerState(clearActionError: () => void) {
  const [selected, setSelected] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Entry | null>(null);

  function openCreate() {
    clearActionError();
    setCreating(true);
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    clearActionError();
  }

  function closeDelete() {
    setDeleting(null);
  }

  return {
    selected,
    setSelected,
    editing,
    setEditing,
    creating,
    setCreating,
    deleting,
    setDeleting,
    openCreate,
    closeEditor,
    closeDelete,
  };
}
