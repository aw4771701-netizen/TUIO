import React, {useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Folder, FolderOpen, Trophy, GitBranch, Search, Users, Scale, Archive, Upload, PlayCircle, Plus, Cloud, CloudDownload } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { getCountryFlag } from '@/lib/flags';
import { listParEquipeTournamentArchive, ParEquipeTournamentArchiveRecord, exportParEquipeArchiveBackup, importParEquipeArchiveBackup, generateParEquipeMatch } from '@/lib/par-equipe-tournament-archive';
import { exportFullBackup, restoreFromBackup } from '@/lib/backup';
import { AGE_GROUPS, GENDERS, getWeightCategories } from '@/lib/tkd-data';
import { toast } from 'sonner';

function ageLabel(v: string | undefined, ar: boolean) {
  if (!v) return ar ? 'فئة عمرية غير محددة' : 'Age group not set';
  const m: Record<string, string> = {
    kids: ar ? 'صغار' : 'Kids', cadet: ar ? 'كاديت' : 'Cadet', junior: ar ? 'جونيور' : 'Junior',
    senior: ar ? 'كبار' : 'Senior', u21: 'U21', veteran: ar ? 'قدامى' : 'Veteran'
  };
  return m[v] || v;
}
function genderLabel(v: string | undefined, ar: boolean) {
  return v === 'female' ? (ar ? 'إناث' : 'Female') : v === 'male' ? (ar ? 'ذكور' : 'Male') : (ar ? 'الجنس غير محدد' : 'Gender not set');
}

function TeamCard({ team, ar }: { team: any; ar: boolean }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
      <div className="flex items-center gap-2 mb-2">
        {team.teamLogo && <img src={team.teamLogo} alt="" className="w-9 h-9 rounded-lg object-cover" />}
        {team.clubLogo && <img src={team.clubLogo} alt="" className="w-7 h-7 rounded-full object-cover border border-white/10" />}
        <div className="min-w-0">
          <div className="font-bold text-sm truncate">{team.name}</div>
          <div className="text-[10px] text-white/45 truncate">{[team.club, team.country && `${getCountryFlag(team.country)} ${team.country}`].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <div className="space-y-1">
        {(team.roster || []).map((p: any, i: number) => (
          <div key={p.id || `${p.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-white/[.025] px-2 py-1.5 text-[11px]">
            <span className="w-4 text-white/30">{i + 1}</span>
            {p.photo && <img src={p.photo} alt="" className="w-5 h-5 rounded-full object-cover" />}
            <span className="truncate flex-1 font-semibold">{p.name}</span>
            {p.nationality && <span>{getCountryFlag(p.nationality)}</span>}
            {p.playerNumber != null && <span className="text-white/40">#{p.playerNumber}</span>}
            {p.seedNumber != null && <span className="text-yellow-300/70">S{p.seedNumber}</span>}
            {p.rounds != null && <span className="text-white/35">R{p.rounds}</span>}
          </div>
        ))}
        {!team.roster?.length && <div className="text-[10px] text-white/35">{ar ? 'لاعبون غير مسجلين' : 'No players recorded'}</div>}
      </div>
    </div>
  );
}

function WeightFolder({ rec, ar, open, onToggle }: { rec: ParEquipeTournamentArchiveRecord; ar: boolean; open: boolean; onToggle: () => void }) {
  const navigate = useNavigate();
  const remainingMatches = rec.matches.filter(m => m.status !== 'COMPLETED');
  return (
    <div className="rounded-xl border border-white/10 overflow-hidden bg-black/10">
      <button onClick={onToggle} className="w-full px-3 py-2.5 flex items-center gap-2 text-start hover:bg-white/[.03]">
        {open ? <FolderOpen size={13} className="text-yellow-300" /> : <Folder size={13} className="text-yellow-300" />}
        <Scale size={12} className="text-white/40" />
        <span className="text-[11px] font-bold flex-1">{rec.weightCategory || (ar ? 'كل الأوزان' : 'All weights')}</span>
        <span className="text-[9px] text-white/35">{rec.teams.length} {ar ? 'فرق' : 'teams'} · {rec.teams.reduce((n, t) => n + (t.roster?.length || 0), 0)} {ar ? 'لاعب' : 'players'} · {rec.matches.length} {ar ? 'مباراة' : 'matches'}</span>
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
      {open && (
        <div className="p-3 pt-1 border-t border-white/5">
          <div className="flex flex-wrap gap-2 text-[9px] text-white/45 mb-3">
            <span>📅 {rec.eventDate || '—'}</span><span>📍 {rec.eventLocation || '—'}</span>
            {rec.division && <span>◈ {rec.division}</span>}<span><GitBranch size={10} className="inline" /> {rec.playMode || '—'}</span>
          </div>
          <div className="grid md:grid-cols-2 gap-2">{rec.teams.map(t => <TeamCard key={t.id || t.name} team={t} ar={ar} />)}</div>
          {remainingMatches.length > 0 && (
            <div className="mt-3 rounded-lg bg-[hsl(var(--primary))]/5 border border-[hsl(var(--primary))]/20 p-2">
              <div className="text-[9px] font-black text-[hsl(var(--primary))] mb-1.5 flex items-center gap-1">
                <PlayCircle size={11} /> {ar ? `استكمال المباريات المتبقية في هذا الوزن (${remainingMatches.length})` : `Continue remaining matches for this weight (${remainingMatches.length})`}
              </div>
              <div className="space-y-1">
                {remainingMatches.map(m => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-[9px] text-white/70 px-2 py-1.5 rounded bg-black/20">
                    <span>#{m.matchNumber || '—'} · {m.team1 || '—'} vs {m.team2 || '—'} {m.matNumber ? `· MAT ${m.matNumber}` : ''}</span>
                    <button
                      onClick={() => navigate('/admin', { state: {
                        parEquipeContinue: {
                          tournamentId: rec.tournamentId, tournamentName: rec.tournamentName,
                          ageGroup: rec.ageGroup, gender: rec.gender, weightCategory: rec.weightCategory,
                          matchId: m.id, team1: m.team1, team2: m.team2, matchNumber: m.matchNumber,
                        },
                      } })}
                      className="shrink-0 px-2 py-1 rounded-full bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] font-black"
                    >
                      {ar ? 'فتح في Admin' : 'Open in Admin'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {rec.matches.length > 0 && (
            <div className="mt-3 rounded-lg bg-white/[.02] border border-white/10 p-2">
              <div className="text-[9px] font-black text-yellow-300 mb-1">{ar ? 'الشجرة / المباريات' : 'BRACKET / MATCHES'}</div>
              <div className="grid sm:grid-cols-2 gap-1">
                {rec.matches.map(m => <div key={m.id} className="text-[9px] text-white/55 px-2 py-1 rounded bg-black/20">#{m.matchNumber || '—'} · R{m.round || '—'} · MAT {m.matNumber || '—'} · {m.team1 || '—'} vs {m.team2 || '—'} {m.status === 'COMPLETED' ? '✓' : ''}</div>)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ParEquipeTournamentArchive() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [expandedTournament, setExpandedTournament] = useState<string | null>(null);
  const [expandedGender, setExpandedGender] = useState<string | null>(null);
  const [expandedAge, setExpandedAge] = useState<string | null>(null);
  const [expandedWeight, setExpandedWeight] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const importInputRef = useRef<HTMLInputElement>(null);
  const cloudRestoreInputRef = useRef<HTMLInputElement>(null);
  const [cloudBusy, setCloudBusy] = useState(false);

  // --- "+ إضافة مباراة" generator: gender → age group → weight, then just
  // the two team names. Auto-fills tournament/gender/age/weight from the
  // selection above; writes both a real Tournament record and this Par
  // Équipe archive record from the same source, per request.
  const [genOpen, setGenOpen] = useState(false);
  const [genTournament, setGenTournament] = useState('');
  const [genGender, setGenGender] = useState<'male' | 'female'>('male');
  const [genAge, setGenAge] = useState('senior');
  const [genWeight, setGenWeight] = useState('');
  const [genTeam1, setGenTeam1] = useState('');
  const [genTeam2, setGenTeam2] = useState('');
  const genWeightOptions = React.useMemo(() => getWeightCategories(genAge, genGender), [genAge, genGender]);

  const handleGenerate = () => {
    const rec = generateParEquipeMatch({
      tournamentName: genTournament, gender: genGender, ageGroup: genAge,
      weightCategory: genWeight, team1: genTeam1, team2: genTeam2,
    });
    if (!rec) {
      toast.error(ar ? 'أدخل اسم البطولة، الوزن، واسمي الفريقين' : 'Enter tournament name, weight, and both team names');
      return;
    }
    toast.success(ar ? 'تم إنشاء المباراة وحفظها في Par Équipe والبطولة' : 'Match created and saved in both Par Équipe and Tournament');
    setGenTeam1(''); setGenTeam2('');
    setRefreshTick(v => v + 1);
    setOpen(true);
  };

  const records = React.useMemo(() => {
    const all = listParEquipeTournamentArchive();
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(r => [r.tournamentName, r.ageGroup, r.gender, r.weightCategory, r.division, r.eventLocation, ...r.teams.flatMap(t => [t.name, t.club, t.country, ...(t.roster || []).map((p: any) => `${p.name} ${p.nationality || ''} ${p.playerNumber ?? ''} ${p.seedNumber ?? ''}`)])].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [query, open, refreshTick]);

  const tournaments = React.useMemo(() => {
    const map = new Map<string, ParEquipeTournamentArchiveRecord[]>();
    records.forEach(r => { const a = map.get(r.tournamentName) || []; a.push(r); map.set(r.tournamentName, a); });
    return Array.from(map.entries());
  }, [records]);

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const count = importParEquipeArchiveBackup(String(reader.result || ''));
        setRefreshTick(v => v + 1);
        toast.success(ar ? `تم استيراد ${count} سجل` : `Imported ${count} record(s)`);
      } catch {
        toast.error(ar ? 'تعذّرت قراءة ملف النسخة الاحتياطية' : 'Could not read this backup file');
      }
    };
    reader.readAsText(file);
  };

  const handleCloudBackup = async () => {
    setCloudBusy(true);
    try {
      await exportFullBackup();
      toast.success(ar ? 'تم تنزيل نسخة احتياطية كاملة (كل البطولات + Par Équipe)' : 'Full backup downloaded (all tournaments + Par Équipe)');
    } catch (e: any) {
      toast.error(ar ? `فشلت النسخة الاحتياطية: ${e?.message || ''}` : `Backup failed: ${e?.message || ''}`);
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudRestore = async (file: File) => {
    setCloudBusy(true);
    try {
      const result = await restoreFromBackup(file);
      setRefreshTick(v => v + 1);
      toast.success(ar ? 'تم الاسترجاع بنجاح' : 'Restored successfully');
      console.log('[restore]', result);
    } catch (e: any) {
      toast.error(ar ? `فشل الاسترجاع: ${e?.message || ''}` : `Restore failed: ${e?.message || ''}`);
    } finally {
      setCloudBusy(false);
    }
  };

  return (
    <div className="panel p-4 mb-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button onClick={() => setOpen(v => !v)} className="flex-1 flex items-center justify-between text-xs font-display font-bold text-[hsl(var(--primary))]">
          <span className="flex items-center gap-1"><Trophy size={12} />{ar ? 'أرشيف بطولات Par Équipe' : 'Par Équipe Tournament Archive'}</span>
        </button>
        <button onClick={() => setGenOpen(v => !v)} title={ar ? 'إضافة مباراة' : 'Add match'}
          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-[hsl(var(--primary))]/15 hover:bg-[hsl(var(--primary))]/25 text-[10px] font-bold text-[hsl(var(--primary))]">
          <Plus size={11} /> {ar ? 'إضافة مباراة' : 'Add Match'}
        </button>
        <button onClick={exportParEquipeArchiveBackup} title={ar ? 'نسخة احتياطية' : 'Backup'}
          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70">
          <Archive size={11} /> {ar ? 'نسخة احتياطية' : 'Backup'}
        </button>
        <button onClick={() => importInputRef.current?.click()} title={ar ? 'استيراد نسخة احتياطية' : 'Import backup'}
          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70">
          <Upload size={11} /> {ar ? 'استيراد' : 'Import'}
        </button>
        <button onClick={handleCloudBackup} disabled={cloudBusy} title={ar ? 'نسخة احتياطية كاملة (سحابة) — كل البطولات + Par Équipe' : 'Full backup (cloud) — all tournaments + Par Équipe'}
          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70 disabled:opacity-40">
          <Cloud size={11} /> {cloudBusy ? (ar ? 'جاري...' : '...') : (ar ? 'نسخة كاملة (سحابة)' : 'Full backup (cloud)')}
        </button>
        <button onClick={() => cloudRestoreInputRef.current?.click()} disabled={cloudBusy} title={ar ? 'استرجاع نسخة احتياطية كاملة' : 'Restore full backup'}
          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70 disabled:opacity-40">
          <CloudDownload size={11} /> {ar ? 'استرجاع (سحابة)' : 'Restore (cloud)'}
        </button>
        <input ref={importInputRef} type="file" accept="application/json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleImportFile(f); }} />
        <input ref={cloudRestoreInputRef} type="file" accept="application/json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleCloudRestore(f); }} />
        <button onClick={() => setOpen(v => !v)} className="shrink-0">
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
      <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">{ar ? 'البطولة ← الجنس ← الفئة السنية ← الوزن ← الفرق واللاعبون ← الشجرة والمباريات. طبقة إضافية فوق الحفظ الحالي.' : 'Tournament → gender → age group → weight → teams and players → bracket and matches. Additive layer; existing match storage remains untouched.'}</p>

      {genOpen && (
        <div className="mt-3 rounded-xl border border-[hsl(var(--primary))]/25 bg-[hsl(var(--primary))]/5 p-3 space-y-2">
          <div className="text-[10px] font-black text-[hsl(var(--primary))]">{ar ? 'إضافة مباراة جديدة — اختر الجنس ثم الفئة ثم الوزن، وأدخل اسمي الفريقين فقط' : 'Add new match — pick gender, then age, then weight, then just the two team names'}</div>
          <input value={genTournament} onChange={e => setGenTournament(e.target.value)} placeholder={ar ? 'اسم البطولة' : 'Tournament name'}
            className="w-full rounded-lg bg-black/20 border border-white/10 px-2.5 py-1.5 text-xs outline-none" />
          <div className="grid grid-cols-3 gap-2">
            <select value={genGender} onChange={e => setGenGender(e.target.value as 'male' | 'female')} className="rounded-lg bg-black/20 border border-white/10 px-2 py-1.5 text-xs">
              {GENDERS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
            <select value={genAge} onChange={e => setGenAge(e.target.value)} className="rounded-lg bg-black/20 border border-white/10 px-2 py-1.5 text-xs">
              {AGE_GROUPS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
            <select value={genWeight} onChange={e => setGenWeight(e.target.value)} className="rounded-lg bg-black/20 border border-white/10 px-2 py-1.5 text-xs">
              <option value="">{ar ? 'اختر الوزن' : 'Select weight'}</option>
              {genWeightOptions.map(w => <option key={w} value={w}>{w}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input value={genTeam1} onChange={e => setGenTeam1(e.target.value)} placeholder={ar ? 'اسم الفريق 1 (Chung)' : 'Team 1 name (Chung)'}
              className="rounded-lg bg-black/20 border border-white/10 px-2.5 py-1.5 text-xs outline-none" />
            <input value={genTeam2} onChange={e => setGenTeam2(e.target.value)} placeholder={ar ? 'اسم الفريق 2 (Hong)' : 'Team 2 name (Hong)'}
              className="rounded-lg bg-black/20 border border-white/10 px-2.5 py-1.5 text-xs outline-none" />
          </div>
          <button onClick={handleGenerate} className="w-full rounded-lg bg-[hsl(var(--primary))] text-black font-black text-xs py-2">
            {ar ? 'توليد Generate' : 'Generate'}
          </button>
        </div>
      )}
      {open && <>
        <div className="mt-3 relative"><Search size={13} className="absolute start-3 top-1/2 -translate-y-1/2 text-white/35" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={ar ? 'بحث عن بطولة، فريق، لاعب، فئة أو وزن…' : 'Search tournament, team, player, category or weight…'} className="w-full rounded-lg bg-white/[.03] border border-white/10 px-8 py-2 text-xs outline-none" /></div>
        {tournaments.length === 0 ? <div className="mt-3 py-6 text-center text-xs text-white/35">{ar ? 'لا توجد سجلات منظمة بعد.' : 'No structured records yet.'}</div> :
          <div className="mt-3 space-y-2">
            {tournaments.map(([name, rows]) => {
              const tOpen = expandedTournament === name;
              const genderGroups = new Map<string, ParEquipeTournamentArchiveRecord[]>();
              rows.forEach(r => { const g = r.gender || 'unknown'; const a = genderGroups.get(g) || []; a.push(r); genderGroups.set(g, a); });
              const playerCount = rows.reduce((n, r) => n + r.teams.reduce((x, t) => x + (t.roster?.length || 0), 0), 0);
              return <div key={name} className="rounded-xl border border-white/10 overflow-hidden">
                <button onClick={() => setExpandedTournament(tOpen ? null : name)} className="w-full flex items-center gap-2 px-3 py-3 bg-white/[.02] text-start">
                  {tOpen ? <FolderOpen size={15} className="text-yellow-300" /> : <Folder size={15} className="text-yellow-300" />}
                  <Trophy size={13} className="text-yellow-300/70" /><span className="font-black text-xs truncate flex-1">{name}</span>
                  <span className="text-[9px] text-white/35">{genderGroups.size} {ar ? 'أجناس' : 'genders'} · {rows.length} {ar ? 'أوزان' : 'weights'} · {playerCount} {ar ? 'لاعب' : 'players'}</span>
                  {tOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
                {tOpen && <div className="p-2 space-y-2">
                  {Array.from(genderGroups.entries()).map(([gender, genderRows]) => {
                    const gKey = `${name}|${gender}`; const gOpen = expandedGender === gKey;
                    const ageGroups = new Map<string, ParEquipeTournamentArchiveRecord[]>();
                    genderRows.forEach(r => { const a = r.ageGroup || 'unknown'; const list = ageGroups.get(a) || []; list.push(r); ageGroups.set(a, list); });
                    return <div key={gKey} className="rounded-xl border border-white/10 overflow-hidden">
                      <button onClick={() => setExpandedGender(gOpen ? null : gKey)} className="w-full px-3 py-2.5 flex items-center gap-2 text-start bg-white/[.015]">
                        {gOpen ? <FolderOpen size={13} className="text-blue-300" /> : <Folder size={13} className="text-blue-300" />}
                        <span className="font-black text-[11px] flex-1">{genderLabel(gender, ar)}</span><span className="text-[9px] text-white/35">{ageGroups.size} {ar ? 'فئات سنية' : 'age groups'}</span>{gOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                      </button>
                      {gOpen && <div className="p-2 space-y-2">
                        {Array.from(ageGroups.entries()).map(([age, ageRows]) => {
                          const aKey = `${gKey}|${age}`; const aOpen = expandedAge === aKey;
                          return <div key={aKey} className="rounded-xl border border-white/10 overflow-hidden">
                            <button onClick={() => setExpandedAge(aOpen ? null : aKey)} className="w-full px-3 py-2 flex items-center gap-2 text-start">
                              {aOpen ? <FolderOpen size={12} className="text-cyan-300" /> : <Folder size={12} className="text-cyan-300" />}<Users size={11} className="text-white/35" />
                              <span className="font-bold text-[11px] flex-1">{ageLabel(age, ar)}</span><span className="text-[9px] text-white/35">{ageRows.length} {ar ? 'أوزان' : 'weights'}</span>{aOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                            </button>
                            {aOpen && <div className="p-2 space-y-1">{ageRows.map(rec => { const wKey = `${aKey}|${rec.id}`; return <WeightFolder key={rec.id} rec={rec} ar={ar} open={expandedWeight === wKey} onToggle={() => setExpandedWeight(expandedWeight === wKey ? null : wKey)} />; })}</div>}
                          </div>;
                        })}
                      </div>}
                    </div>;
                  })}
                </div>}
              </div>;
            })}
          </div>}
      </>}
    </div>
  );
}
