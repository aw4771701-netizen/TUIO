import React,{useState} from 'react';
import { useAccessControl, UserRole } from '@/context/AccessControlContext';
import { logAudit } from '@/lib/audit-log';
import { toast } from 'sonner';

type User={id:string;name:string;role:UserRole;pin:string;active:boolean};
const KEY='wab-tkd-users-v1';
const defaults:User[]=[{id:'admin',name:'Administrator',role:'ADMIN',pin:'9999',active:true},{id:'supervisor',name:'Supervisor',role:'SUPERVISOR',pin:'2222',active:true},{id:'referee',name:'Referee',role:'REFEREE',pin:'1111',active:true}];
const load=():User[]=>{try{const x=JSON.parse(localStorage.getItem(KEY)||'null');return Array.isArray(x)&&x.length?x:defaults}catch{return defaults}};
export default function TournamentUsersPanel(){const {isAdmin}=useAccessControl();const [users,setUsers]=useState<User[]>(load);const [name,setName]=useState('');const [role,setRole]=useState<UserRole>('REFEREE');const [pin,setPin]=useState('');
 const save=(next:User[])=>{setUsers(next);localStorage.setItem(KEY,JSON.stringify(next));};
 if(!isAdmin)return <div className="text-xs text-muted-foreground">ADMIN permission required.</div>;
 return <div className="space-y-3"><div className="grid md:grid-cols-4 gap-2"><input className="w-full rounded-lg bg-black/20 border border-white/10 px-3 py-2 text-xs" placeholder="User name" value={name} onChange={e=>setName(e.target.value)}/><select className="w-full rounded-lg bg-black/20 border border-white/10 px-3 py-2 text-xs" value={role} onChange={e=>setRole(e.target.value as UserRole)}><option>REFEREE</option><option>SUPERVISOR</option><option>ADMIN</option></select><input className="w-full rounded-lg bg-black/20 border border-white/10 px-3 py-2 text-xs" placeholder="PIN" value={pin} onChange={e=>setPin(e.target.value)} /><button className="rounded-lg bg-[hsl(var(--gold))] text-black px-3 py-2 text-[9px] font-black" onClick={()=>{if(!name||!pin)return;const u={id:crypto.randomUUID(),name,role,pin,active:true};save([...users,u]);setName('');setPin('');logAudit('user_created',`Created ${role} user ${name}`);toast.success('User created')}}>ADD USER</button></div><div className="space-y-2">{users.map(u=><div key={u.id} className="flex items-center justify-between rounded-xl border border-white/10 p-3"><div><div className="font-black text-xs">{u.name}</div><div className="text-[9px] text-muted-foreground">{u.role} · PIN ••••</div></div><button className="px-3 py-1 rounded bg-white/5 text-[9px] font-black" onClick={()=>save(users.map(x=>x.id===u.id?{...x,active:!x.active}:x))}>{u.active?'ACTIVE':'DISABLED'}</button></div>)}</div></div>}
