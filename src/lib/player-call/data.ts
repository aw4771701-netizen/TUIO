import type { UpcomingRound } from './types'
import { getFlagUrl, getIso2 } from '@/lib/flags'

/**
 * Centralized, editable data source for the PLAYER CALL broadcast.
 * Every visual component reads from this structure — never hardcode
 * player information inside components. The operator panel edits a copy
 * of this object at runtime.
 */
export const upcomingRound: UpcomingRound = {
  round: 3,
  roundStage: 'SEMI-FINAL',
  category: 'Senior Men',
  weightCategory: '-68 KG',
  eventDate: '12 MAY 2024',
  eventLocation: 'World Arena · Morocco',

  redPlayer: {
    name: 'EMRE YILDIRIM',
    photo: '/player-call/red-player.png',
    teamName: 'HONG CLUB',
    clubName: 'HONG CLUB',
    teamLogo: '/player-call/hong-club-logo.png',
    clubLogo: '/player-call/hong-club-logo.png',
    country: 'TURKEY',
    flag: 'tr',
    weight: '-68 KG',
    ranking: 'A+',
    seed: 1,
    previousScore: '120.5',
    winRate: 62,
  },

  bluePlayer: {
    name: 'YASSINE EL HADDADI',
    photo: '/player-call/blue-player.png',
    teamName: 'CHUNG CLUB',
    clubName: 'CHUNG CLUB',
    teamLogo: '/player-call/chung-club-logo.png',
    clubLogo: '/player-call/chung-club-logo.png',
    country: 'MOROCCO',
    flag: 'ma',
    weight: '-68 KG',
    ranking: 'A',
    seed: 2,
    previousScore: '135.5',
    winRate: 38,
  },
}

/** Common country-name → ISO alpha-2 lookup so operators can type a name. */
export const COUNTRY_CODES: Record<string, string> = {
  turkey: 'tr',
  türkiye: 'tr',
  turkiye: 'tr',
  morocco: 'ma',
  maroc: 'ma',
  france: 'fr',
  germany: 'de',
  spain: 'es',
  italy: 'it',
  'united states': 'us',
  usa: 'us',
  'united kingdom': 'gb',
  uk: 'gb',
  korea: 'kr',
  'south korea': 'kr',
  japan: 'jp',
  china: 'cn',
  brazil: 'br',
  egypt: 'eg',
  iran: 'ir',
  jordan: 'jo',
  serbia: 'rs',
  croatia: 'hr',
  russia: 'ru',
  ukraine: 'ua',
  mexico: 'mx',
  canada: 'ca',
  azerbaijan: 'az',
  uzbekistan: 'uz',
  thailand: 'th',
  taiwan: 'tw',
  greece: 'gr',
  netherlands: 'nl',
  belgium: 'be',
  poland: 'pl',
  tunisia: 'tn',
  algeria: 'dz',
}

/**
 * Resolve a flag field into an <img> src.
 * Accepts a full URL, an ISO alpha-2 code, or a country name.
 */
export function resolveFlagSrc(flag: string, country: string): string | null {
  const value = (flag || '').trim()
  if (value.startsWith('http') || value.startsWith('/') || value.startsWith('data:')) {
    return value
  }
  let code = value.toLowerCase()
  if (code.length !== 2) {
    code = COUNTRY_CODES[country.trim().toLowerCase()] ?? ''
  }
  if (!code) {
    const iso2 = getIso2(flag || country)
    if (iso2) code = iso2.toLowerCase()
  }
  if (!code) return null
  return getFlagUrl(code, 160) || null
}
