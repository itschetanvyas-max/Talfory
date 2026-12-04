import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useData } from '@/app/DataContext';
import { buildIndex } from '@/lib/selectors';
import type { CorrectionRequestType } from './types';

export const keys = {
  market: ['market'] as const,
  lists: ['talent-lists'] as const,
  monitored: ['monitored'] as const,
  members: ['members'] as const,
  jobs: ['jobs'] as const,
  audit: ['audit'] as const,
  corrections: ['corrections'] as const,
};

/** Shared market data plus pre-computed lookups (memoised per dataset). */
export function useMarket() {
  const { provider } = useData();
  return useQuery({
    queryKey: keys.market,
    queryFn: async () => buildIndex(await provider.getMarketData()),
    staleTime: 5 * 60_000,
  });
}

export function useTalentLists() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.lists, queryFn: () => provider.getTalentLists() });
}

export function useMonitored() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.monitored, queryFn: () => provider.getMonitoredCompanyIds() });
}

export function useMembers() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.members, queryFn: () => provider.getMembers() });
}

export function useJobs() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.jobs, queryFn: () => provider.getJobs() });
}

export function useAuditLog(enabled: boolean) {
  const { provider } = useData();
  return useQuery({ queryKey: keys.audit, queryFn: () => provider.getAuditLog(), enabled });
}

export function useCorrections() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.corrections, queryFn: () => provider.getCorrectionRequests() });
}

export function useListMutations() {
  const { provider } = useData();
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: keys.lists });
    qc.invalidateQueries({ queryKey: keys.audit });
  };
  return {
    create: useMutation({ mutationFn: (v: { name: string; description?: string }) => provider.createTalentList(v), onSuccess: invalidate }),
    add: useMutation({ mutationFn: (v: { listId: string; professionalIds: string[] }) => provider.addToList(v.listId, v.professionalIds), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: (v: { listId: string; professionalId: string }) => provider.removeFromList(v.listId, v.professionalId), onSuccess: invalidate }),
  };
}

export function useMonitorMutation() {
  const { provider } = useData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { companyId: string; monitored: boolean }) => provider.setMonitored(v.companyId, v.monitored),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.monitored });
      qc.invalidateQueries({ queryKey: keys.audit });
    },
  });
}

export function useCorrectionMutation() {
  const { provider } = useData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { professionalId: string | null; type: CorrectionRequestType; details: string }) => provider.createCorrectionRequest(v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.corrections });
      qc.invalidateQueries({ queryKey: keys.audit });
    },
  });
}

export function useAudit() {
  const { provider } = useData();
  const qc = useQueryClient();
  return (action: string, entity?: { type: string; id?: string | null }, metadata?: Record<string, unknown>) =>
    provider.recordAudit(action, entity, metadata).then(() => qc.invalidateQueries({ queryKey: keys.audit }));
}
