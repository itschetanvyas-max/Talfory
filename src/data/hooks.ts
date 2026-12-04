import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useData } from '@/app/DataContext';
import { buildIndex } from '@/lib/selectors';
import type { ActivityType, CorrectionRequestType, Job, JobInput, ReviewStatus } from './types';
import type { DataProvider } from './provider';

export const keys = {
  market: ['market'] as const,
  lists: ['talent-lists'] as const,
  monitored: ['monitored'] as const,
  members: ['members'] as const,
  jobs: ['jobs'] as const,
  audit: ['audit'] as const,
  corrections: ['corrections'] as const,
  activities: ['activities'] as const,
  outcomes: ['outcomes'] as const,
  reviews: ['reviews'] as const,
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

export function useActivities() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.activities, queryFn: () => provider.getActivities() });
}
export function useOutcomes() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.outcomes, queryFn: () => provider.getOutcomes() });
}
export function useReviews() {
  const { provider } = useData();
  return useQuery({ queryKey: keys.reviews, queryFn: () => provider.getReviews() });
}

export function useJobMutations() {
  const { provider } = useData();
  const qc = useQueryClient();
  const done = () => {
    qc.invalidateQueries({ queryKey: keys.jobs });
    qc.invalidateQueries({ queryKey: keys.audit });
  };
  return {
    create: useMutation({ mutationFn: (v: JobInput) => provider.createJob(v), onSuccess: done }),
    setStatus: useMutation({ mutationFn: (v: { jobId: string; status: Job['status'] }) => provider.updateJobStatus(v.jobId, v.status), onSuccess: done }),
    saveMatches: useMutation({ mutationFn: (v: { jobId: string; matches: Parameters<DataProvider['saveRoleMatches']>[1] }) => provider.saveRoleMatches(v.jobId, v.matches), onSuccess: done }),
  };
}

export function useFeedbackMutation() {
  const { provider } = useData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { professionalId: string; predictionId: string | null; jobId: string | null; type: ActivityType; notes: string | null; occurredAt: string }) => provider.recordActivity(v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.activities });
      qc.invalidateQueries({ queryKey: keys.outcomes });
      qc.invalidateQueries({ queryKey: keys.audit });
    },
  });
}

export function useReviewMutation() {
  const { provider } = useData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { predictionId: string; status: ReviewStatus; note: string | null }) => provider.reviewPrediction(v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.reviews });
      qc.invalidateQueries({ queryKey: keys.audit });
    },
  });
}
