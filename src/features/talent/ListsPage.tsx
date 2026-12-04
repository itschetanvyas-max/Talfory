import { useState } from 'react';
import { Download, Plus, X } from 'lucide-react';
import { useListMutations, useMarket, useTalentLists } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Button, Card, CardHeader, ConfidencePill, EmptyState, ErrorState, Field, Input, LikelihoodBadge, Modal, PageHeader, PageSkeleton, Table, Td, Th, WindowBadge, cn, useToast } from '@/components/ui';
import { ProfessionalCell } from '@/components/shared';
import { fmtDate } from '@/lib/format';
import { exportTalentCsv } from './listTools';

export default function ListsPage() {
  const market = useMarket();
  const lists = useTalentLists();
  const { create, remove } = useListMutations();
  const { can, provider } = useData();
  const toast = useToast();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (market.isLoading || lists.isLoading) return <PageSkeleton />;
  if (market.error || lists.error) return <ErrorState error={market.error ?? lists.error} onRetry={() => { market.refetch(); lists.refetch(); }} />;
  const all = lists.data!.lists;
  const active = all.find((l) => l.id === activeId) ?? all[0];
  const rows = active
    ? lists.data!.members.filter((x) => x.list_id === active.id).map((x) => ({ member: x, row: market.data!.rowById.get(x.professional_id) })).filter((x) => x.row)
    : [];

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Name must be at least 2 characters.');
    try {
      const l = await create.mutateAsync({ name, description: desc });
      setActiveId(l.id);
      setNewOpen(false);
      setName('');
      setDesc('');
      toast('List created');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create list');
    }
  };

  return (
    <div>
      <PageHeader
        title="Talent lists"
        description="Shortlists shared across your organisation. Lists are private to your organisation."
        actions={can('lists.edit') && <Button variant="primary" onClick={() => setNewOpen(true)}><Plus className="size-3.5" /> New list</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit p-1.5">
          {all.length ? all.map((l) => {
            const count = lists.data!.members.filter((x) => x.list_id === l.id).length;
            return (
              <button key={l.id} onClick={() => setActiveId(l.id)} className={cn('flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px]', active?.id === l.id ? 'bg-canvas font-medium' : 'hover:bg-canvas/60')}>
                <span className="truncate">{l.name}</span>
                <span className="tabular text-xs text-ink-3">{count}</span>
              </button>
            );
          }) : <EmptyState title="No lists yet" />}
        </Card>

        {active && (
          <Card>
            <CardHeader
              title={active.name}
              description={`${active.description ?? ''}${active.description ? ' · ' : ''}Created ${fmtDate(active.created_at)}`}
              actions={can('export') && rows.length > 0 && (
                <Button size="sm" onClick={async () => {
                  exportTalentCsv(rows.map((r) => r.row!), `${active.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, provider.mode === 'demo');
                  await provider.recordAudit('export.list_csv', { type: 'talent_list', id: active.id }, { rows: rows.length });
                  toast(`Exported ${rows.length} professionals`);
                }}><Download className="size-3.5" /> Export CSV</Button>
              )}
            />
            {rows.length ? (
              <Table>
                <thead><tr><Th>Professional</Th><Th>Company</Th><Th>Mobility likelihood</Th><Th>Window</Th><Th>Confidence</Th><Th>Added</Th><Th /></tr></thead>
                <tbody>
                  {rows.map(({ member, row }) => (
                    <tr key={member.professional_id}>
                      <Td><ProfessionalCell p={row!.professional} sub={row!.professional.current_title} /></Td>
                      <Td>{row!.company?.name ?? '—'}</Td>
                      <Td>{row!.prediction && <LikelihoodBadge band={row!.prediction.likelihood_band} score={row!.prediction.score} />}</Td>
                      <Td>{row!.prediction && <WindowBadge window={row!.prediction.forecast_window} />}</Td>
                      <Td>{row!.prediction && <ConfidencePill level={row!.prediction.confidence} />}</Td>
                      <Td className="text-xs text-ink-2">{fmtDate(member.added_at)}</Td>
                      <Td>
                        {can('lists.edit') && (
                          <button aria-label={`Remove ${row!.professional.full_name} from list`} title="Remove from list" className="rounded p-1 text-ink-3 hover:bg-canvas hover:text-bad-ink"
                            onClick={() => remove.mutate({ listId: active.id, professionalId: member.professional_id }, { onSuccess: () => toast('Removed from list') })}>
                            <X className="size-4" />
                          </button>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : <EmptyState title="This list is empty" description="Add professionals from Talent Discovery or a profile page." />}
          </Card>
        )}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New talent list"
        footer={<><Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button><Button variant="primary" onClick={submit} loading={create.isPending}>Create list</Button></>}>
        <div className="space-y-3">
          <Field label="Name" htmlFor="list-name" error={error ?? undefined}><Input id="list-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Description (optional)" htmlFor="list-desc"><Input id="list-desc" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        </div>
      </Modal>
    </div>
  );
}
