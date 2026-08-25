export type PendingSyncAction={id:string;type:string;payload:any;createdAt:string};
const KEY='wab-tkd-offline-sync-queue-v1';
export function getPendingSyncActions():PendingSyncAction[]{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}}
export function queueSyncAction(type:string,payload:any){const next=[...getPendingSyncActions(),{id:crypto.randomUUID(),type,payload,createdAt:new Date().toISOString()}];localStorage.setItem(KEY,JSON.stringify(next));window.dispatchEvent(new CustomEvent('wab-sync-queue-changed'));return next.length;}
export function clearPendingSyncActions(){localStorage.removeItem(KEY);window.dispatchEvent(new CustomEvent('wab-sync-queue-changed'));}
export function isOnline(){return typeof navigator==='undefined'?true:navigator.onLine;}
