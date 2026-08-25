// A lightweight, fully local audit log. This app has no login/user-account
// system, so "who" is just a free-text name the operator can optionally set
// (falls back to "Unknown"); the log still answers "what changed and when",
// which is the main thing operators asked for.

const KEY = 'kyorugi_audit_log';
const MAX_ENTRIES = 300;

export interface AuditEntry {
  ts: string; // ISO timestamp
  action: string; // short machine-readable tag, e.g. 'config_saved', 'tournament_deleted'
  details: string; // human-readable summary
  actor?: string;
}

export function getAuditActor(): string {
  try { return localStorage.getItem('kyorugi_audit_actor') || ''; } catch { return ''; }
}

export function setAuditActor(name: string) {
  try { localStorage.setItem('kyorugi_audit_actor', name); } catch { /* ignore */ }
}

export function logAudit(action: string, details: string) {
  try {
    const raw = localStorage.getItem(KEY);
    const list: AuditEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift({ ts: new Date().toISOString(), action, details, actor: getAuditActor() || undefined });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ENTRIES)));
  } catch { /* localStorage unavailable — logging is best-effort */ }
}

export function getAuditLog(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function clearAuditLog() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
