import { MatchState, PlayerColor, ScoreType, ScoreEvent } from '@/types/tkd';

const STRIKE_QUALITY: Record<ScoreType, number> = {
  turning_head: 10,
  head_kick: 7,
  turning_kick: 6,
  trunk_kick: 4,
  punch: 2,
  manual: 1,
  gamjeom: -3,
};

export interface TiebreakerResult {
  winner: PlayerColor;
  reason: string;
  chungAdvantage: number;
  hongAdvantage: number;
  round?: number;
  details: {
    chungStrikeQuality: number;
    hongStrikeQuality: number;
    chungPenalties: number;
    hongPenalties: number;
    chungHighStrikes: number;
    hongHighStrikes: number;
  };
}

// Analyze tiebreaker for a specific round only
export function analyzeTiebreaker(state: MatchState, round?: number): TiebreakerResult {
  const targetRound = round || state.currentRound;
  
  // Filter events for the specific round only
  const roundEvents = state.events.filter(e => e.round === targetRound);
  
  const chungEvents = roundEvents.filter(e => e.player === 'chung' && e.type !== 'gamjeom');
  const hongEvents = roundEvents.filter(e => e.player === 'hong' && e.type !== 'gamjeom');
  
  const chungStrikeQuality = chungEvents.reduce((sum, e) => sum + STRIKE_QUALITY[e.type], 0);
  const hongStrikeQuality = hongEvents.reduce((sum, e) => sum + STRIKE_QUALITY[e.type], 0);
  
  const chungHighStrikes = chungEvents.filter(e => 
    e.type === 'head_kick' || e.type === 'turning_head' || e.type === 'turning_kick'
  ).length;
  const hongHighStrikes = hongEvents.filter(e => 
    e.type === 'head_kick' || e.type === 'turning_head' || e.type === 'turning_kick'
  ).length;
  
  // Count gamjeoms for this round only
  const chungPenalties = roundEvents.filter(e => e.player === 'chung' && e.type === 'gamjeom').length;
  const hongPenalties = roundEvents.filter(e => e.player === 'hong' && e.type === 'gamjeom').length;
  
  const chungAdvantage = chungStrikeQuality + (chungHighStrikes * 2) - (chungPenalties * 3);
  const hongAdvantage = hongStrikeQuality + (hongHighStrikes * 2) - (hongPenalties * 3);
  
  let winner: PlayerColor;
  let reason: string;
  
  // Gamjeom count is checked FIRST, before anything else — fewer warnings
  // wins outright, regardless of strike quality. Only when both sides have
  // the exact same number of gamjeom does the tiebreaker fall back to
  // comparing strike quality / high-value techniques as before.
  if (chungPenalties !== hongPenalties) {
    winner = chungPenalties < hongPenalties ? 'chung' : 'hong';
    reason = `AI Decision (Round ${targetRound}): ${winner.toUpperCase()} wins by fewer penalties (${winner === 'chung' ? chungPenalties : hongPenalties} vs ${winner === 'chung' ? hongPenalties : chungPenalties})`;
  } else if (chungAdvantage > hongAdvantage) {
    winner = 'chung';
    reason = generateReason('chung', targetRound, chungStrikeQuality, hongStrikeQuality, chungHighStrikes, hongHighStrikes, chungPenalties, hongPenalties);
  } else if (hongAdvantage > chungAdvantage) {
    winner = 'hong';
    reason = generateReason('hong', targetRound, hongStrikeQuality, chungStrikeQuality, hongHighStrikes, chungHighStrikes, hongPenalties, chungPenalties);
  } else {
    const lastScore = [...roundEvents].reverse().find(e => e.type !== 'gamjeom');
    winner = lastScore?.player || 'chung';
    reason = `AI Decision (Round ${targetRound}): Equal advantage — last scoring player wins (Superiority)`;
  }
  
  return {
    winner,
    reason,
    chungAdvantage,
    hongAdvantage,
    round: targetRound,
    details: { chungStrikeQuality, hongStrikeQuality, chungPenalties, hongPenalties, chungHighStrikes, hongHighStrikes },
  };
}

function generateReason(
  winner: string, round: number, winnerQuality: number, loserQuality: number,
  winnerHigh: number, loserHigh: number, winnerPen: number, loserPen: number
): string {
  const parts: string[] = [];
  if (winnerQuality > loserQuality) parts.push('higher strike quality');
  if (winnerHigh > loserHigh) parts.push(`more high-value techniques (${winnerHigh} vs ${loserHigh})`);
  if (winnerPen < loserPen) parts.push('fewer penalties');
  if (parts.length === 0) parts.push('overall superiority analysis');
  return `AI Decision (Round ${round}): ${winner.toUpperCase()} wins by ${parts.join(', ')}`;
}
