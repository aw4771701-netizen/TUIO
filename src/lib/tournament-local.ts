// Local-storage-backed tournament cache. Supabase may be unconfigured or
// unreachable (see integrations/supabase/client.ts), and even when it works,
// navigating between the Tournament page and the Operator screen unmounts
// TournamentManager and loses all of its local React state. Without some
// form of persistence that survives both of those, the "advance to next
// match" flow breaks: Save silently does nothing, or the operator returns
// to a blank match instead of the tournament's next one.
//
// This gives every tournament a durable local copy (id prefixed "local-" if
// it was never accepted by the cloud) that both TournamentManager and
// OperatorScreen can read/write directly, with no network required.

const PREFIX = 'kyorugi_tournament_';

export interface LocalTournamentRecord {
  id: string;
  name: string;
  gender: string;
  weight_category: string;
  age_group: string;
  format: string;
  bracket_data: any;
  players?: any[];
  created_at: string;
}

export function saveTournamentLocal(t: LocalTournamentRecord) {
  try { localStorage.setItem(PREFIX + t.id, JSON.stringify(t)); } catch { /* localStorage unavailable */ }
}

export function loadTournamentLocal(id: string): LocalTournamentRecord | null {
  try {
    const raw = localStorage.getItem(PREFIX + id);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadAllLocalTournaments(): LocalTournamentRecord[] {
  const out: LocalTournamentRecord[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) {
        try { out.push(JSON.parse(localStorage.getItem(k) || '')); } catch { /* skip a corrupted entry */ }
      }
    }
  } catch { /* localStorage unavailable */ }
  return out;
}

export function deleteTournamentLocal(id: string) {
  try { localStorage.removeItem(PREFIX + id); } catch { /* localStorage unavailable */ }
}

export function isLocalTournamentId(id: string | undefined | null): boolean {
  return !!id && id.startsWith('local-');
}
