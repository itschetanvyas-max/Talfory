import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useListMutations, useTalentLists } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Button, Field, Input, Modal, Select, cn, useToast } from '@/components/ui';
import { downloadCsv, toCsv } from '@/lib/csv';
import type { TalentRow } from '@/lib/selectors';
import { BAND_LABEL, WINDOW_LABEL } from '@/components/ui/Badge';
import { SENIORITY_LABEL } from '@/lib/format';

/** Membership of the organisation's default "Saved professionals" list. */
export function useSaved() {
  const lists = useTalentLists();
  const { add, remove } = useListMutations();
  const defaultList = lists.data?.lists.find((l) => l.is_default) ?? null;
  const savedIds = useMemo(
    () => new Set((lists.data?.members ?? []).filter((m) => m.list_id === defaultList?.id).map((m) => m.professional_id)),
    [lists.data, defaultList],
  );
  const toggle = async (professionalId: string) => {
    if (!defaultList) throw new Error('No default list found for your organisation.');
    if (savedIds.has(professionalId)) await remove.mutateAsync({ listId: defaultList.id, professionalId });
    else await add.mutateAsync({ listId: defaultList.id, professionalIds: [professionalId] });
    return !savedIds.has(professionalId);
  };
  return { savedIds, toggle, ready: !!defaultList, busy: add.isPending || remove.isPending };
}

export function SaveButton({ professionalId, compact }: { professionalId: string; compact?: boolean }) {
  const { can } = useData();
  const { savedIds, toggle, ready } = useSaved();
  const toast = useToast();
  const saved = savedIds.has(professionalId);
  if (!can('lists.edit')) return null;
  const onClick = async () => {
    try {
      const nowSaved = await toggle(professionalId);
      toast(nowSaved ? 'Saved to “Saved professionals”' : 'Removed from saved');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update', 'error');
    }
  };
  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!ready}
        aria-pressed={saved}
        aria-label={saved ? 'Remove from saved' : 'Save professional'}
        title={saved ? 'Saved — click to remove' : 'Save'}
        className={cn('rounded p-1 hover:bg-canvas', saved ? 'text-brand' : 'text-ink-3 hover:text-ink')}
      >
        {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
      </button>
    );
  }
  return (
    <Button onClick={onClick} disabled={!ready} aria-pressed={saved}>
      {saved ? <BookmarkCheck className="size-3.5 text-brand" /> : <Bookmark className="size-3.5" />}
      {saved ? 'Saved' : 'Save'}
    </Button>
  );
}

export function AddToListModal({ open, onClose, professionalIds }: { open: boolean; onClose: () => void; professionalIds: string[] }) {
  const lists = useTalentLists();
  const { add, create } = useListMutations();
  const toast = useToast();
  const [listId, setListId] = useState('');
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const creating = listId === '__new__';

  const submit = async () => {
    setError(null);
    try {
      let target = listId;
      if (creating) {
        if (newName.trim().length < 2) return setError('Give the new list a name (at least 2 characters).');
        target = (await create.mutateAsync({ name: newName })).id;
      }
      if (!target) return setError('Choose a list.');
      await add.mutateAsync({ listId: target, professionalIds });
      toast(`Added ${professionalIds.length} professional${professionalIds.length === 1 ? '' : 's'} to list`);
      setListId('');
      setNewName('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add to list');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add to talent list"
      description={`${professionalIds.length} professional${professionalIds.length === 1 ? '' : 's'} selected`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} loading={add.isPending || create.isPending}>Add to list</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="List" htmlFor="list-select">
          <Select id="list-select" value={listId} onChange={(e) => setListId(e.target.value)}>
            <option value="">Choose a list…</option>
            {lists.data?.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value="__new__">+ Create a new list</option>
          </Select>
        </Field>
        {creating && (
          <Field label="New list name" htmlFor="new-list-name">
            <Input id="new-list-name" value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Q1 platform engineering" />
          </Field>
        )}
        {error && <p role="alert" className="text-xs text-bad-ink">{error}</p>}
      </div>
    </Modal>
  );
}

/** CSV of talent rows. Includes the provenance / estimate disclaimer as a preamble. */
export function exportTalentCsv(rows: TalentRow[], filename: string, synthetic: boolean) {
  const csv = toCsv(
    rows,
    [
      { header: 'Name', value: (r) => r.professional.full_name },
      { header: 'Current role', value: (r) => r.professional.current_title },
      { header: 'Current company', value: (r) => r.company?.name },
      { header: 'Location', value: (r) => r.professional.location },
      { header: 'Job function', value: (r) => r.professional.job_function },
      { header: 'Seniority', value: (r) => SENIORITY_LABEL[r.professional.seniority] },
      { header: 'Years experience', value: (r) => r.professional.years_experience },
      { header: 'Key signals', value: (r) => r.keySignals.join('; ') },
      { header: 'Mobility likelihood (estimate)', value: (r) => (r.prediction ? BAND_LABEL[r.prediction.likelihood_band] : 'Not assessed') },
      { header: 'Mobility index (0-100)', value: (r) => r.prediction?.score },
      { header: 'Forecast window', value: (r) => (r.prediction ? WINDOW_LABEL[r.prediction.forecast_window] : '') },
      { header: 'Confidence', value: (r) => r.prediction?.confidence },
      { header: 'Model version', value: (r) => r.prediction?.model_version },
      { header: 'Assessed at', value: (r) => r.prediction?.assessed_at.slice(0, 10) },
    ],
    [
      synthetic ? 'SYNTHETIC DEMO DATA - all records are fictional.' : 'Confidential - authorised use only.',
      'Mobility likelihood is a probabilistic baseline estimate, not a confirmed intention to change employer. Not for automated employment decisions.',
      `Exported ${new Date().toISOString()}`,
    ],
  );
  downloadCsv(filename, csv);
}
