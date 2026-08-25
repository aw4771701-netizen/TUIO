import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAuditActor, setAuditActor, logAudit } from '@/lib/audit-log';

export type UserRole = 'REFEREE' | 'SUPERVISOR' | 'ADMIN';

const ROLE_KEY = 'wab-tkd-active-role-v1';
const PIN_KEY = 'wab-tkd-role-pins-v1';

type RolePins = Record<UserRole, string>;
const DEFAULT_PINS: RolePins = { REFEREE: '1111', SUPERVISOR: '2222', ADMIN: '9999' };

function loadPins(): RolePins {
  try {
    const parsed = JSON.parse(localStorage.getItem(PIN_KEY) || '{}');
    return { ...DEFAULT_PINS, ...parsed };
  } catch { return DEFAULT_PINS; }
}

interface AccessContextValue {
  role: UserRole;
  isReferee: boolean;
  isSupervisor: boolean;
  isAdmin: boolean;
  canOperate: boolean;
  canManageTournament: boolean;
  canManageSystem: boolean;
  canRestore: boolean;
  canFinalize: boolean;
  canEditFinal: boolean;
  canExport: boolean;
  switchRole: (role: UserRole, pin: string) => boolean;
  setRole: (role: UserRole) => void;
  getRoleLabel: (role?: UserRole) => string;
  userName: string;
  isAuthenticated: boolean;
  login: (name: string, role: UserRole, pin: string) => boolean;
  logout: () => void;
  lock: () => void;
  lastActivity: number;
  touchActivity: () => void;
}

const AccessControlContext = createContext<AccessContextValue | null>(null);
const USER_KEY = 'wab-tkd-auth-user-v1';
const SESSION_KEY = 'wab-tkd-auth-session-v1';
const LAST_ACTIVITY_KEY = 'wab-tkd-last-activity-v1';
const AUTO_LOCK_MS = 30 * 60 * 1000;

export function AccessControlProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>(() => {
    const saved = localStorage.getItem(ROLE_KEY) as UserRole | null;
    return saved === 'ADMIN' || saved === 'SUPERVISOR' || saved === 'REFEREE' ? saved : 'REFEREE';
  });
  const [userName, setUserName] = useState(() => localStorage.getItem(USER_KEY) || '');
  const [isAuthenticated, setAuthenticated] = useState(() => localStorage.getItem(SESSION_KEY) === '1' && !!localStorage.getItem(USER_KEY));
  const [lastActivity, setLastActivity] = useState(() => Number(localStorage.getItem(LAST_ACTIVITY_KEY) || Date.now()));

  useEffect(() => { localStorage.setItem(ROLE_KEY, role); }, [role]);
  const touchActivity = useCallback(() => { const now = Date.now(); setLastActivity(now); localStorage.setItem(LAST_ACTIVITY_KEY, String(now)); }, []);
  useEffect(() => {
    if (!isAuthenticated) return;
    const handler = () => touchActivity();
    window.addEventListener('pointerdown', handler); window.addEventListener('keydown', handler);
    const timer = window.setInterval(() => {
      const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || Date.now());
      if (Date.now() - last >= AUTO_LOCK_MS) { setAuthenticated(false); localStorage.removeItem(SESSION_KEY); logAudit('auto_lock', `Auto-locked session for ${userName || 'operator'}`); }
    }, 30000);
    return () => { window.removeEventListener('pointerdown', handler); window.removeEventListener('keydown', handler); window.clearInterval(timer); };
  }, [isAuthenticated, touchActivity, userName]);

  const login = useCallback((name: string, target: UserRole, pin: string) => {
    const pins = loadPins();
    let valid = pins[target] === pin;
    try {
      const users = JSON.parse(localStorage.getItem('wab-tkd-users-v1') || '[]');
      if (Array.isArray(users) && users.length) {
        const account = users.find((u: any) => u.name?.toLowerCase() === name.trim().toLowerCase() && u.role === target && u.active !== false);
        valid = !!account && account.pin === pin;
      }
    } catch {}
    if (!name.trim() || !valid) return false;
    setRoleState(target); setUserName(name.trim()); setAuthenticated(true);
    localStorage.setItem(USER_KEY, name.trim()); localStorage.setItem(SESSION_KEY, '1'); touchActivity(); setAuditActor(name.trim());
    logAudit('login', `${target} login`);
    return true;
  }, [touchActivity]);
  const logout = useCallback(() => { logAudit('logout', `${role} logout`); setAuthenticated(false); localStorage.removeItem(SESSION_KEY); localStorage.removeItem(USER_KEY); setUserName(''); }, [role]);
  const lock = useCallback(() => { logAudit('manual_lock', `${role} session locked`); setAuthenticated(false); localStorage.removeItem(SESSION_KEY); }, [role]);

  const switchRole = useCallback((target: UserRole, pin: string) => {
    if (!isAuthenticated) return false;
    const pins = loadPins();
    if (pins[target] !== pin) return false;
    setRoleState(target); setAuditActor(userName || 'operator'); touchActivity(); logAudit('role_switch', `Switched to ${target}`);
    return true;
  }, [isAuthenticated, touchActivity, userName]);

  const setRole = useCallback((target: UserRole) => setRoleState(target), []);

  const value = useMemo<AccessContextValue>(() => ({
    role,
    isReferee: true,
    isSupervisor: role === 'SUPERVISOR' || role === 'ADMIN',
    isAdmin: role === 'ADMIN',
    canOperate: true,
    canManageTournament: role !== 'REFEREE',
    canManageSystem: role === 'ADMIN',
    canRestore: role !== 'REFEREE',
    canFinalize: role !== 'REFEREE',
    canEditFinal: role === 'ADMIN',
    canExport: true,
    switchRole,
    setRole,
    getRoleLabel: (r = role) => r === 'ADMIN' ? 'ADMIN' : r === 'SUPERVISOR' ? 'SUPERVISOR' : 'REFEREE',
    userName, isAuthenticated, login, logout, lock, lastActivity, touchActivity,
  }), [role, switchRole, setRole, userName, isAuthenticated, login, logout, lock, lastActivity, touchActivity]);

  return <AccessControlContext.Provider value={value}>{children}</AccessControlContext.Provider>;
}

export function useAccessControl() {
  const ctx = useContext(AccessControlContext);
  if (!ctx) throw new Error('useAccessControl must be used inside AccessControlProvider');
  return ctx;
}

export function hasRouteAccess(role: UserRole, path: string) {
  if (path === '/admin') return role === 'ADMIN';
  if (path === '/tournament' || path === '/club-points' || path === '/control-room' || path === '/tournament-control' || path === '/tournament-intelligence' || path === '/tournament-operations' || path === '/tournament-finalization' || path === '/final-command' || path === '/final-operations-pro' || path === '/qa-test-center') return role !== 'REFEREE';
  return true;
}
