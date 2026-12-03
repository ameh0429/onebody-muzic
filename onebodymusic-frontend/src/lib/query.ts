import { QueryClient, useQuery } from '@tanstack/react-query';
import { api } from './api';
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60000, gcTime: 300000, retry: false, refetchOnWindowFocus: false } } });
const durationStorageKey = 'onebodymusic:platform-durations:v1';
type DurationMap = Record<string, number>;

function savedDurations(): DurationMap {
  try {
    const value = JSON.parse(localStorage.getItem(durationStorageKey) || '{}') as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? value as DurationMap : {};
  } catch { return {}; }
}

export function hydrateSongDurations<T>(value: T): T {
  const durations = savedDurations();
  function visit(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(visit);
    if (!item || typeof item !== 'object') return item;
    const record = item as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(record)) next[key] = visit(child);
    const id = typeof record.id === 'string' ? record.id : '';
    if (id && typeof record.durationSeconds === 'number' && record.durationSeconds === 0 && durations[id]) next.durationSeconds = durations[id];
    if (id && (record.durationSeconds === null || record.durationSeconds === undefined) && durations[id]) next.durationSeconds = durations[id];
    return next;
  }
  return visit(value) as T;
}

function updateDuration(value: unknown, songId: string, seconds: number): unknown {
  if (Array.isArray(value)) return value.map(item => updateDuration(item, songId, seconds));
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) next[key] = updateDuration(child, songId, seconds);
  if (record.id === songId && 'durationSeconds' in record) next.durationSeconds = seconds;
  return next;
}

export function rememberSongDuration(songId: string, seconds: number) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400) return;
  const durations = savedDurations();
  durations[songId] = seconds;
  try { localStorage.setItem(durationStorageKey, JSON.stringify(durations)); } catch { /* In-memory query data still receives the duration. */ }
  for (const query of queryClient.getQueryCache().getAll()) {
    const data = query.state.data;
    if (data !== undefined) queryClient.setQueryData(query.queryKey, updateDuration(data, songId, seconds));
  }
}

export function useApi<T>(path: string) { return useQuery({ queryKey: [path], queryFn: async ({ signal }) => hydrateSongDurations((await api.get<T>(path, { signal })).data) }); }
export function refresh() { return queryClient.invalidateQueries(); }
