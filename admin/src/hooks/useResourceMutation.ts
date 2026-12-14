import { useState } from 'react';
import { createEntry, deleteEntry, updateEntry, type Entry, type ResourceKey } from '../api';
import { messageOf } from '../utils';

export function useResourceMutation(resource: ResourceKey, refresh: () => Promise<void>) {
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3500);
  }

  async function save(data: Record<string, unknown>, editing: Entry | null) {
    setSaving(true);
    setActionError('');
    try {
      if (editing) await updateEntry(resource, editing, data);
      else await createEntry(resource, data);
      showNotice(editing ? 'Modifications enregistrées.' : 'Élément ajouté.');
    } catch (saveError) {
      setActionError(messageOf(saveError));
      setSaving(false);
      return false;
    }

    setSaving(false);
    try {
      await refresh();
    } catch (refreshError) {
      return { refreshError: `Enregistrement effectué, mais la liste n’a pas pu être actualisée : ${messageOf(refreshError)}` };
    }
    return true;
  }

  async function remove(entry: Entry) {
    setSaving(true);
    setActionError('');
    try {
      await deleteEntry(resource, entry);
      showNotice('Élément supprimé.');
    } catch (deleteError) {
      setActionError(messageOf(deleteError));
      setSaving(false);
      return false;
    }

    setSaving(false);
    try {
      await refresh();
    } catch (refreshError) {
      return { refreshError: `Suppression effectuée, mais la liste n’a pas pu être actualisée : ${messageOf(refreshError)}` };
    }
    return true;
  }

  function clearActionError() {
    setActionError('');
  }

  return { saving, actionError, notice, save, remove, clearActionError, setActionError };
}
