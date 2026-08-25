// ===== Category Library =====
//
// Lets an organizer drill down GENDER → AGE GROUP → WEIGHT CATEGORY and,
// inside a chosen weight, see every match already saved there and add new
// ones with a single "Generate" click (only player/team names are typed —
// tournament name, gender, age group and weight are filled automatically
// from the selected category).
//
// Every match created this way — Individual (1v1) or Par Équipe (team) —
// is attached to ONE canonical "category tournament" per gender+age+weight
// combo, so it always lives inside a Tournament record (never an orphan
// match), and the same bucket is reused every time that combo is picked
// again instead of forking a new tournament per session.
//
// Follows the exact local-first-then-best-effort-cloud-sync pattern already
// used by tournament-local.ts / match-local.ts / TournamentManager, so the
// feature keeps working offline and never blocks on the network.

import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import { AGE_GROUPS, getWeightCategories } from '@/lib/tkd-data';
import {
  saveTournamentLocal,
  loadAllLocalTournaments,
  isLocalTournamentId,
  LocalTournamentRecord,
} from '@/lib/tournament-local';
import { saveMatchLocal, loadAllMatchesLocal, LocalMatchRecord } from '@/lib/match-local';

const CUSTOM_WEIGHTS_KEY = 'kyorugi_custom_weight_categories';

export { AGE_GROUPS };

function customWeightsKey(gender: string, ageGroup: string) {
  return `${ageGroup}_${gender}`;
}

function loadCustomWeightsMap(): Record<string, string[]> {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_WEIGHTS_KEY) || '{}');
  } catch {
    return {};
  }
}

/** Organizer-added weight category, e.g. a class not in the standard preset list. Persists locally and is offered again for the same gender+age combo. */
export function addCustomWeightCategory(gender: string, ageGroup: string, weight: string): void {
  const trimmed = weight.trim();
  if (!trimmed) return;
  const map = loadCustomWeightsMap();
  const k = customWeightsKey(gender, ageGroup);
  const list = map[k] || [];
  if (!list.includes(trimmed)) {
    map[k] = [...list, trimmed];
    try { localStorage.setItem(CUSTOM_WEIGHTS_KEY, JSON.stringify(map)); } catch { /* localStorage unavailable */ }
  }
}

/** Preset weight categories for this gender/age, plus any custom ones the organizer previously added. */
export function getAllWeightCategories(gender: string, ageGroup: string): string[] {
  const preset = getWeightCategories(ageGroup, gender);
  const custom = loadCustomWeightsMap()[customWeightsKey(gender, ageGroup)] || [];
  const merged = [...preset];
  for (const w of custom) if (!merged.includes(w)) merged.push(w);
  return merged;
}

export interface CategoryBucket {
  gender: string;
  ageGroup: string;
  weightCategory: string;
}

function bucketName(b: CategoryBucket): string {
  const ageLabel = AGE_GROUPS.find(a => a.value === b.ageGroup)?.label || b.ageGroup;
  const genderLabel = b.gender === 'male' ? 'Male' : 'Female';
  return `${genderLabel} · ${ageLabel} · ${b.weightCategory}`.replace(/\s+/g, ' ').trim();
}

export interface CategoryTournamentRef {
  id: string;
  name: string;
}

/**
 * Finds the one tournament that represents this exact gender+age+weight
 * bucket, creating it (local-first, then best-effort cloud) the first time
 * that combination is opened. Every later "Generate match" call for the
 * same bucket reuses this same tournament id.
 */
export async function getOrCreateCategoryTournament(bucket: CategoryBucket): Promise<CategoryTournamentRef | null> {
  const name = bucketName(bucket);

  // 1) Already-known local bucket (works offline, and is checked first so a
  //    previously-offline-created bucket is never forked into a duplicate).
  const localMatch = loadAllLocalTournaments().find(
    t => t.gender === bucket.gender && t.age_group === bucket.ageGroup && t.weight_category === bucket.weightCategory,
  );

  // 2) Ask the cloud, if configured — it is the source of truth once reachable.
  if (isSupabaseConfigured) {
    try {
      const { data: existing, error: findErr } = await supabase
        .from('tournaments')
        .select('id, name')
        .eq('gender', bucket.gender)
        .eq('age_group', bucket.ageGroup)
        .eq('weight_category', bucket.weightCategory)
        .limit(1)
        .maybeSingle();
      if (findErr) throw findErr;
      if (existing) {
        saveTournamentLocal({
          id: existing.id, name: existing.name, gender: bucket.gender, weight_category: bucket.weightCategory,
          age_group: bucket.ageGroup, format: 'knockout', bracket_data: null, created_at: new Date().toISOString(),
        });
        return existing;
      }

      // Nothing in the cloud yet. If we already have a local-only copy,
      // promote it to the cloud instead of creating a second bucket.
      if (localMatch && isLocalTournamentId(localMatch.id)) {
        const { data: promoted, error: promoteErr } = await supabase
          .from('tournaments')
          .insert({ name: localMatch.name || name, gender: bucket.gender, age_group: bucket.ageGroup, weight_category: bucket.weightCategory, format: 'knockout', status: 'active' })
          .select('id, name')
          .single();
        if (promoteErr) throw promoteErr;
        if (promoted) {
          saveTournamentLocal({
            id: promoted.id, name: promoted.name, gender: bucket.gender, weight_category: bucket.weightCategory,
            age_group: bucket.ageGroup, format: 'knockout', bracket_data: null, created_at: new Date().toISOString(),
          });
          return promoted;
        }
      }

      const { data: created, error: createErr } = await supabase
        .from('tournaments')
        .insert({ name, gender: bucket.gender, age_group: bucket.ageGroup, weight_category: bucket.weightCategory, format: 'knockout', status: 'active' })
        .select('id, name')
        .single();
      if (createErr) throw createErr;
      if (created) {
        saveTournamentLocal({
          id: created.id, name: created.name, gender: bucket.gender, weight_category: bucket.weightCategory,
          age_group: bucket.ageGroup, format: 'knockout', bracket_data: null, created_at: new Date().toISOString(),
        });
        return created;
      }
    } catch (e) {
      console.warn('getOrCreateCategoryTournament: cloud unavailable, using local bucket', e);
    }
  }

  // 3) Fully offline fallback.
  if (localMatch) return { id: localMatch.id, name: localMatch.name };
  const id = `local-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)}`;
  const rec: LocalTournamentRecord = {
    id, name, gender: bucket.gender, weight_category: bucket.weightCategory, age_group: bucket.ageGroup,
    format: 'knockout', bracket_data: null, created_at: new Date().toISOString(),
  };
  saveTournamentLocal(rec);
  return { id, name };
}

export interface CategoryMatchSummary {
  id: string;
  matchNumber: number | null;
  chungName: string;
  hongName: string;
  status: string | null;
  winner: string | null;
  classification: '1v1' | 'team';
}

/** Every match already saved under this category tournament — cloud rows first, plus any purely-local ones the cloud hasn't seen yet. */
export async function listCategoryMatches(tournamentId: string): Promise<CategoryMatchSummary[]> {
  const localAll: LocalMatchRecord[] = loadAllMatchesLocal().filter(m => m.tournament_id === tournamentId);
  let cloud: CategoryMatchSummary[] = [];

  if (isSupabaseConfigured && !isLocalTournamentId(tournamentId)) {
    try {
      const { data, error } = await supabase
        .from('matches')
        .select('id, match_number, chung_name, hong_name, status, winner, config')
        .eq('tournament_id', tournamentId)
        .order('match_number', { ascending: true });
      if (error) throw error;
      cloud = (data || []).map(m => ({
        id: m.id,
        matchNumber: m.match_number,
        chungName: m.chung_name || '',
        hongName: m.hong_name || '',
        status: m.status,
        winner: m.winner,
        classification: ((m.config as any)?.classification === 'team' ? 'team' : '1v1') as '1v1' | 'team',
      }));
    } catch (e) {
      console.warn('listCategoryMatches: cloud fetch failed, showing local cache only', e);
    }
  }

  const seen = new Set(cloud.map(c => c.id));
  const localOnly: CategoryMatchSummary[] = localAll
    .filter(m => !seen.has(m.id))
    .map(m => ({
      id: m.id,
      matchNumber: m.match_number,
      chungName: m.chung_name || '',
      hongName: m.hong_name || '',
      status: m.status,
      winner: m.winner,
      classification: (m.competition_mode === 'par_equipe' ? 'team' : '1v1') as '1v1' | 'team',
    }));

  return [...cloud, ...localOnly].sort((a, b) => (a.matchNumber ?? 0) - (b.matchNumber ?? 0));
}

export interface QuickAddMatchInput {
  gender: string;
  ageGroup: string;
  weightCategory: string;
  classification: '1v1' | 'team';
  chungName: string; // Individual: player name · Par Équipe: team/club name
  hongName: string;
  chungNationality?: string;
  hongNationality?: string;
}

export interface QuickAddMatchResult {
  matchId: string;
  tournamentId: string;
  tournamentName: string;
}

/**
 * The one-click "Generate" action: only names are supplied by the caller —
 * tournament, gender, age group and weight are taken from the already-
 * selected category bucket and filled in automatically. Works the same way
 * for an Individual (1v1) match and a Par Équipe (team) match; both always
 * end up saved inside a Tournament record, never floating unattached.
 */
export async function quickAddMatch(input: QuickAddMatchInput): Promise<QuickAddMatchResult | null> {
  const chungName = input.chungName.trim();
  const hongName = input.hongName.trim();
  if (!chungName || !hongName) return null;

  const tournament = await getOrCreateCategoryTournament({
    gender: input.gender, ageGroup: input.ageGroup, weightCategory: input.weightCategory,
  });
  if (!tournament) return null;

  const existing = await listCategoryMatches(tournament.id);
  const nextMatchNumber = existing.length > 0 ? Math.max(...existing.map(m => m.matchNumber ?? 0)) + 1 : 1;
  const competitionMode = input.classification === 'team' ? 'par_equipe' : 'knockout';

  const localFallback = (matchId: string) => {
    saveMatchLocal({
      id: matchId, competition_name: tournament.name, match_number: nextMatchNumber,
      weight_category: input.weightCategory, gender: input.gender, age_group: input.ageGroup,
      match_stage: null, chung_name: chungName, hong_name: hongName,
      chung_nationality: input.chungNationality || null, hong_nationality: input.hongNationality || null,
      status: 'waiting', winner: null, tournament_id: tournament.id, competition_mode: competitionMode,
    });
  };

  if (isSupabaseConfigured && !isLocalTournamentId(tournament.id)) {
    try {
      const { data, error } = await supabase
        .from('matches')
        .insert({
          tournament_id: tournament.id,
          match_number: nextMatchNumber,
          competition_name: tournament.name,
          weight_category: input.weightCategory,
          gender: input.gender,
          age_group: input.ageGroup,
          chung_name: chungName,
          hong_name: hongName,
          chung_nationality: input.chungNationality || '',
          hong_nationality: input.hongNationality || '',
          status: 'waiting',
          competition_mode: competitionMode,
          config: { classification: input.classification },
        })
        .select('id')
        .single();
      if (error) throw error;
      if (data) {
        localFallback(data.id);
        return { matchId: data.id, tournamentId: tournament.id, tournamentName: tournament.name };
      }
    } catch (e) {
      console.warn('quickAddMatch: cloud insert failed, match kept locally only', e);
    }
  }

  const localId = `local-match-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)}`;
  localFallback(localId);
  return { matchId: localId, tournamentId: tournament.id, tournamentName: tournament.name };
}
