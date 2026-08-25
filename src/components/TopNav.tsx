import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Settings, Gavel, Monitor, Users, Trophy, Globe, ShieldAlert, Radio, MapPin, GitBranch, Activity, Menu, ChevronDown, Swords, LayoutDashboard, ListChecks, ClipboardList, Settings2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useMatch } from '@/context/MatchContext';
import { getMatControlMode } from '@/lib/mat-status';
import { useAccessControl } from '@/context/AccessControlContext';
import ConnectionBadge from './ConnectionBadge';
import appIconUrl from '@/assets/app-icon.png';
import RoleSwitcher from './RoleSwitcher';
import BroadcastControl from './BroadcastControl';

const HOME_ITEMS = [
  { path: '/operator', label: 'مباراة فردية', en: 'Individual Match', icon: Swords },
  { path: '/operator', label: 'الحكم الرئيسي', en: 'Operator', icon: Gavel },
  { path: '/scoreboard', label: 'شاشة الجمهور', en: 'Audience', icon: Monitor },
  { path: '/judge', label: 'الحكام', en: 'Judge', icon: Users },
  { path: '/tournament', label: 'البطولة', en: 'Tournament', icon: Trophy },
  { path: '/admin', label: 'الإدارة', en: 'Admin', icon: Settings },
  { path: '/operator', label: 'Par Équipe', en: 'Par Équipe', icon: Swords, state: { scrollTo: 'par-equipe-archive' } },
] as const;

const OTHER_ITEMS = [
  { path: '/club-points', label: 'ترتيب الأندية', en: 'Club Ranking', icon: ShieldAlert },
  { path: '/control-room', label: 'غرفة التحكم', en: 'Control Room', icon: Radio },
  { path: '/tournament-control', label: 'مركز الشجرة', en: 'Bracket Control', icon: GitBranch },
  { path: '/tournament-intelligence', label: 'ذكاء البطولة', en: 'Tournament Intelligence', icon: Activity },
  { path: '/tournament-wall', label: 'شاشة البطولة', en: 'Tournament Wall', icon: Radio },
  { path: '/results-wall', label: 'شاشة النتائج', en: 'Results Wall', icon: Trophy },
  { path: '/tournament-operations', label: 'عمليات البطولة', en: 'Tournament Operations', icon: LayoutDashboard },
  { path: '/tournament-finalization', label: 'إنهاء البطولة', en: 'Tournament Finalization', icon: ListChecks },
  { path: '/final-command', label: 'مركز الأوامر النهائي', en: 'Final Command Center', icon: ClipboardList },
  { path: '/final-operations', label: 'مركز العمليات', en: 'Final Operations Hub', icon: Settings2 },
  { path: '/final-operations-pro', label: 'العمليات الاحترافية', en: 'Final Operations Pro', icon: Settings2 },
  { path: '/qa-test-center', label: 'مركز الاختبار', en: 'QA / Test Center', icon: Activity },
  { path: '/install', label: 'التثبيت', en: 'Install', icon: Settings2 },
] as const;

export default function TopNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, setLang } = useI18n();
  const { state } = useMatch();
  const { role } = useAccessControl();
  const showControlRoom = getMatControlMode() === 'control_room';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [menuOpen]);

  const go = (path: string, state?: any) => {
    setMenuOpen(false);
    navigate(path, state ? { state } : undefined);
  };

  const direct = HOME_ITEMS.filter(item => !(item.path === '/admin' && role !== 'ADMIN'));
  const extras = OTHER_ITEMS.filter(item => item.path !== '/control-room' || showControlRoom || role !== 'REFEREE');

  return (
    <nav className="w-full flex items-center gap-1.5 px-2 py-2 overflow-visible">
      <button onClick={() => go('/')} className="flex items-center gap-1.5 pe-2 shrink-0 group" title="WAB-TKD">
        <img src={appIconUrl} alt="WAB-TKD" className="w-7 h-7 rounded-md shrink-0" style={{ boxShadow: '0 0 12px hsl(45 93% 58% / 0.4)' }} />
        <span className="font-display font-black text-[10px] sm:text-xs tracking-wider brand-metal-text">WAB-TKD</span>
      </button>
      <button onClick={() => go('/')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${location.pathname === '/' ? 'bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))]/70 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`} title={lang === 'ar' ? 'الرئيسية' : 'Home'}>
        <Home size={13} /><span className="hidden lg:inline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
      </button>
      {direct.map((item, index) => {
        const Icon = item.icon;
        const itemState = (item as any).state as any;
        const active = location.pathname === item.path && (!itemState || location.state?.scrollTo === itemState.scrollTo);
        return <button key={`${item.path}-${index}`} onClick={() => go(item.path, itemState)} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${active ? 'bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))]/55 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--secondary))]'}`} title={lang === 'ar' ? item.label : item.en}>
          <Icon size={12} /><span>{lang === 'ar' ? item.label : item.en}</span>
        </button>;
      })}
      <div className="relative shrink-0" ref={menuRef}>
        <button onClick={() => setMenuOpen(v => !v)} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${menuOpen ? 'bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))]/70 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`} aria-expanded={menuOpen} title={lang === 'ar' ? 'باقي النوافذ' : 'Other windows'}>
          <Menu size={13} /><span>{lang === 'ar' ? 'القائمة' : 'MENU'}</span><ChevronDown size={12} className={menuOpen ? 'rotate-180' : ''} />
        </button>
        {menuOpen && <div className="absolute top-[calc(100%+4px)] start-0 z-[1000] w-[min(320px,90vw)] max-h-[72vh] overflow-y-auto rounded-xl border border-white/10 bg-[#0a0c12] p-1.5 shadow-[0_24px_70px_rgba(0,0,0,.65)]">
          {extras.map(item => { const Icon = item.icon; const active = location.pathname === item.path; return <button key={item.path} onClick={() => go(item.path)} className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-start transition-colors ${active ? 'bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-white/5'}`}><Icon size={14} /><span>{lang === 'ar' ? item.label : item.en}</span></button>; })}
        </div>}
      </div>
      {state.matNumber ? <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--gold))]/15 text-[hsl(var(--gold))] text-xs font-bold shrink-0"><MapPin size={12} /> {lang === 'ar' ? 'بساط' : 'MAT'} {String(state.matNumber).padStart(2, '0')}</span> : null}
      <div className="ms-auto flex items-center gap-1.5 shrink-0"><BroadcastControl /><RoleSwitcher /><ConnectionBadge compact /><button onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--gold))]/10 text-[hsl(var(--gold))] text-xs font-semibold shrink-0"><Globe size={12} />{lang === 'en' ? 'العربية' : 'EN'}</button></div>
    </nav>
  );
}
