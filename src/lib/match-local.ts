// Mirrors the finished/cancelled match rows normally read from the
// Supabase `matches` table, but cached locally so the Tournament Bracket
// Strip (TournamentBar) keeps showing accurate match statuses even when
// the cloud is unreachable (see tournament-local.ts for the same pattern
// applied to whole tournaments).

const PREFIX = 'kyorugi_match_';

export interface LocalMatchRecord {
  id: string;
  competition_name: string;
  match_number: number;
  mat_number?: number | null;
  weight_category: string | null;
  gender: string | null;
  age_group: string | null;
  match_stage: string | null;
  chung_name: string | null;
  hong_name: string | null;
  chung_nationality?: string | null;
  hong_nationality?: string | null;
  // Individual matches only (Par Équipe already carries club identity via
  // team_names/club_logos below) — needed so club points can be computed
  // for individual competitions too. Optional: older cached records and
  // any match saved before this field existed simply won't contribute to
  // individual-match club totals (never backfilled/invented — see
  // club-points.ts doc comment).
  chung_club?: string | null;
  hong_club?: string | null;
  chung_score?: number | null;
  hong_score?: number | null;
  chung_gamjeom?: number | null;
  hong_gamjeom?: number | null;
  chung_head_points?: number | null;
  chung_trunk_points?: number | null;
  hong_head_points?: number | null;
  hong_trunk_points?: number | null;
  status: string | null; // 'finished' | 'cancelled'
  winner: string | null;
  win_method?: string | null;
  finished_at?: string | null;
  rounds_data?: any;
  round_winners?: any;
  tournament_id?: string | null;
  competition_mode?: string | null;
  team_names?: { chung: string; hong: string } | null;
  team_logos?: { chung?: string; hong?: string } | null;
  club_logos?: { chung?: string; hong?: string } | null;
  team_country?: { chung?: string; hong?: string } | null;
  // Par Équipe: full roster snapshot at save time — lets the match be
  // fully restored/replayed later (player names, numbers, photos) without
  // re-entering anything.
  team_roster?: { chung: { name: string; nationality: string; rounds?: number; playerNumber?: number; seedNumber?: number; photo?: string }[]; hong: { name: string; nationality: string; rounds?: number; playerNumber?: number; seedNumber?: number; photo?: string }[] } | null;
}

export function saveMatchLocal(m: LocalMatchRecord) {
  try { localStorage.setItem(PREFIX + m.competition_name + '_' + m.match_number, JSON.stringify(m)); } catch { /* ignore */ }
}

export function loadMatchesLocal(competitionName: string): LocalMatchRecord[] {
  const out: LocalMatchRecord[] = [];
  const prefix = PREFIX + competitionName + '_';
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        try { out.push(JSON.parse(localStorage.getItem(k) || '')); } catch { /* skip corrupted entry */ }
      }
    }
  } catch { /* localStorage unavailable */ }
  return out;
}

/** All cached match records across every competition — used for the full local-data backup/export. */
export function loadAllMatchesLocal(): LocalMatchRecord[] {
  const out: LocalMatchRecord[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) {
        try { out.push(JSON.parse(localStorage.getItem(k) || '')); } catch { /* skip corrupted entry */ }
      }
    }
  } catch { /* localStorage unavailable */ }
  return out;
}
