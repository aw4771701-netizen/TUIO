export type OpsLang = 'en' | 'ar';
export type ScreenKind = 'CONTROL' | 'OUTPUT';

export interface OpsMatch {
  id: string; tournament: string; matchNumber: string; mat: string; category: string; weight: string;
  round: string; red: string; blue: string; redScore: number; blueScore: number;
  status: 'READY' | 'LIVE' | 'PAUSED' | 'COMPLETED'; next?: string;
}

export interface OpsTournament {
  id: string; name: string; date: string; status: 'CURRENT' | 'COMPLETED' | 'ARCHIVED';
  mats: number; matches: number; completed: number;
}

export interface OpsNotification { id: string; type: 'info'|'success'|'warning'|'danger'; title: string; body: string; time: string; read: boolean; }

const KEYS = {
  matches: 'wab-final-ops-matches-v2', tournaments: 'wab-final-ops-tournaments-v2', notifications: 'wab-final-ops-notifications-v2',
  screens: 'wab-final-ops-screens-v2', settings: 'wab-final-ops-settings-v2',
};

export const seedMatches: OpsMatch[] = [
  {id:'M004', tournament:'WAB-TKD Championship 2026', matchNumber:'004', mat:'02', category:'Senior', weight:'-68 kg', round:'Round 2 / 3', red:'Youssef BENALI', blue:'Ahmed EL AMRANI', redScore:9, blueScore:12, status:'LIVE', next:'M005'},
  {id:'M005', tournament:'WAB-TKD Championship 2026', matchNumber:'005', mat:'02', category:'Senior', weight:'-68 kg', round:'Round 1 / 3', red:'Omar EL FASSI', blue:'Hamza ALAOUI', redScore:0, blueScore:0, status:'READY'},
  {id:'M006', tournament:'WAB-TKD Championship 2026', matchNumber:'006', mat:'03', category:'Junior', weight:'-58 kg', round:'Round 1 / 3', red:'Rayan ZEROUALI', blue:'Anas AMRANI', redScore:0, blueScore:0, status:'READY'},
  {id:'M007', tournament:'Morocco Team Championship', matchNumber:'007', mat:'01', category:'Team', weight:'-74 kg', round:'Match 3 / 5', red:'ATLAS TKD', blue:'WAB TKD', redScore:2, blueScore:1, status:'PAUSED'},
];

export const seedTournaments: OpsTournament[] = [
  {id:'T2026-01', name:'WAB-TKD Championship 2026', date:'2026-08-20', status:'CURRENT', mats:4, matches:128, completed:74},
  {id:'T2026-TEAM', name:'Morocco Team Championship', date:'2026-08-19', status:'ARCHIVED', mats:3, matches:64, completed:64},
  {id:'T2025-OPEN', name:'WAB-TKD Open 2025', date:'2025-11-14', status:'COMPLETED', mats:4, matches:112, completed:112},
];

export function readJson<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}
export function writeJson<T>(key: string, value: T) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
export function loadMatches() { return readJson<OpsMatch[]>(KEYS.matches, seedMatches); }
export function loadTournaments() { return readJson<OpsTournament[]>(KEYS.tournaments, seedTournaments); }
export function loadNotifications() { return readJson<OpsNotification[]>(KEYS.notifications, []); }
export function addNotification(n: Omit<OpsNotification,'id'|'time'|'read'>) {
  const next: OpsNotification = {...n, id: crypto.randomUUID(), time:new Date().toISOString(), read:false};
  writeJson(KEYS.notifications, [next, ...loadNotifications()].slice(0,100)); return next;
}
export function printReport(title: string, body: string) {
  const w = window.open('', '_blank', 'noopener,noreferrer,width=1000,height=800');
  if (!w) { window.print(); return; }
  w.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>body{font-family:Arial,sans-serif;padding:36px;color:#111}h1{border-bottom:3px solid #b8862c;padding-bottom:10px}pre{white-space:pre-wrap;font-family:Arial;line-height:1.6} .meta{color:#666;font-size:12px}</style></head><body><h1>${escapeHtml(title)}</h1><div class="meta">WAB-TKD • ${new Date().toLocaleString()}</div><pre>${escapeHtml(body)}</pre><script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
}
function escapeHtml(v:string){return v.replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]||c));}
export { KEYS };
