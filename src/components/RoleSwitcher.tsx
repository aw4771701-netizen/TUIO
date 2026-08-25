import React, { useState } from 'react';
import { KeyRound, ShieldCheck, X, LogOut, Lock } from 'lucide-react';
import { useAccessControl, UserRole } from '@/context/AccessControlContext';
import { toast } from 'sonner';

const roles: { value: UserRole; label: string; desc: string }[] = [
  { value: 'REFEREE', label: 'REFEREE', desc: 'Live scoring, calls and match control' },
  { value: 'SUPERVISOR', label: 'SUPERVISOR', desc: 'Referee + tournament/recovery/finalization' },
  { value: 'ADMIN', label: 'ADMIN', desc: 'Full system and configuration access' },
];

export default function RoleSwitcher() {
  const { role, userName, isAuthenticated, login, logout, lock, switchRole } = useAccessControl();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<UserRole>(role);
  const [pin, setPin] = useState('');
  const [name, setName] = useState(userName);
  const [mode, setMode] = useState<'login'|'role'>('login');

  const submit = () => {
    if (mode === 'login') {
      if (login(name, target, pin)) { toast.success(`Signed in as ${target}`); setPin(''); setOpen(false); }
      else toast.error('Invalid user name or PIN');
    } else {
      if (switchRole(target, pin)) { toast.success(`${target} access enabled`); setPin(''); setOpen(false); }
      else toast.error('Invalid role PIN');
    }
  };

  if (!isAuthenticated) return <>
    <button onClick={() => { setMode('login'); setTarget('REFEREE'); setPin(''); setOpen(true); }} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--gold))]/10 text-[hsl(var(--gold))] text-xs font-bold shrink-0"><ShieldCheck size={12}/> LOGIN</button>
    {open && <AuthModal name={name} setName={setName} target={target} setTarget={setTarget} pin={pin} setPin={setPin} onSubmit={submit} onClose={() => setOpen(false)} mode="login" />}
  </>;

  return <>
    <div className="flex items-center gap-1">
      <button onClick={() => { setMode('role'); setTarget(role); setPin(''); setOpen(true); }} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--gold))]/10 text-[hsl(var(--gold))] text-xs font-bold shrink-0" title="Change operator role"><ShieldCheck size={12}/> {role} · {userName}</button>
      <button onClick={() => lock()} className="p-1.5 rounded-lg bg-white/5 text-muted-foreground hover:text-white" title="Lock session"><Lock size={12}/></button>
      <button onClick={() => { logout(); toast.success('Logged out'); }} className="p-1.5 rounded-lg bg-white/5 text-muted-foreground hover:text-red-300" title="Logout"><LogOut size={12}/></button>
    </div>
    {open && <AuthModal name={name} setName={setName} target={target} setTarget={setTarget} pin={pin} setPin={setPin} onSubmit={submit} onClose={() => setOpen(false)} mode={mode} />}
  </>;
}

function AuthModal({ name, setName, target, setTarget, pin, setPin, onSubmit, onClose, mode }: any) {
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
    <div className="w-full max-w-sm rounded-2xl border border-[hsl(var(--gold))]/30 bg-[hsl(var(--background))] shadow-2xl p-5">
      <div className="flex items-center justify-between mb-4"><div><h2 className="font-display font-black">{mode === 'login' ? 'OPERATOR LOGIN' : 'CHANGE ROLE'}</h2><p className="text-xs text-muted-foreground">{mode === 'login' ? 'Local secure tournament session' : 'Protected operator permissions'}</p></div><button onClick={onClose}><X size={18}/></button></div>
      {mode === 'login' && <div className="mb-3"><label className="text-xs font-semibold text-muted-foreground">USER NAME</label><input autoFocus value={name} onChange={e=>setName(e.target.value)} className="w-full mt-1 rounded-lg bg-secondary border border-border px-3 py-2 outline-none" placeholder="Main Referee" /></div>}
      <div className="space-y-2">{roles.map((r: any) => <button key={r.value} onClick={() => setTarget(r.value)} className={`w-full text-left rounded-xl border p-3 ${target === r.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold))]/10' : 'border-border bg-secondary/40'}`}><div className="font-bold text-sm">{r.label}</div><div className="text-[11px] text-muted-foreground">{r.desc}</div></button>)}</div>
      <div className="mt-4"><label className="text-xs font-semibold text-muted-foreground">PIN</label><div className="flex gap-2 mt-1"><div className="flex-1 flex items-center gap-2 rounded-lg bg-secondary border border-border px-3"><KeyRound size={14}/><input value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,8))} onKeyDown={e=>e.key==='Enter'&&onSubmit()} type="password" inputMode="numeric" className="w-full bg-transparent py-2 outline-none" placeholder="PIN" /></div><button onClick={onSubmit} className="px-4 rounded-lg bg-[hsl(var(--gold))] text-black font-black text-xs">{mode === 'login' ? 'LOGIN' : 'UNLOCK'}</button></div></div>
      <p className="mt-3 text-[10px] text-muted-foreground">Default local PINs remain available for this development build: Referee 1111 · Supervisor 2222 · Admin 9999.</p>
    </div>
  </div>;
}
