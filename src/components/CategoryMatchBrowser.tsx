import React, { useEffect, useState } from 'react';
import { X, Plus, Swords, Users, Loader2, ChevronLeft, RefreshCw } from 'lucide-react';
import { AGE_GROUPS } from '@/lib/tkd-data';
import {
  getAllWeightCategories,
  addCustomWeightCategory,
  getOrCreateCategoryTournament,
  listCategoryMatches,
  quickAddMatch,
  CategoryMatchSummary,
  CategoryTournamentRef,
} from '@/lib/category-library';

interface Props {
  onClose: () => void;
  /** Optional: called with the freshly created match id/tournament id so the
   * host screen can, if it wants to, jump straight into it (e.g. Operator). */
  onMatchCreated?: (result: { matchId: string; tournamentId: string; tournamentName: string }) => void;
}

type Step = 'gender' | 'age' | 'weight' | 'matches';

// GENDER → AGE GROUP → WEIGHT CATEGORY browser. Selecting a weight opens
// that category's own "shelf": every match already saved there, plus a
// one-click Generate that only asks for names — tournament, gender, age
// group and weight are already known from the path taken to get here.
// Used for Individual matches, Par Équipe matches, and Admin-created
// matches alike (all three funnel through the same quickAddMatch helper,
// so every match always lands inside a real Tournament record).
export default function CategoryMatchBrowser({ onClose, onMatchCreated }: Props) {
  const [step, setStep] = useState<Step>('gender');
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [ageGroup, setAgeGroup] = useState<string | null>(null);
  const [weightCategory, setWeightCategory] = useState<string | null>(null);

  const [tournament, setTournament] = useState<CategoryTournamentRef | null>(null);
  const [matches, setMatches] = useState<CategoryMatchSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const [addingWeight, setAddingWeight] = useState(false);
  const [newWeight, setNewWeight] = useState('');

  const [showGenerate, setShowGenerate] = useState(false);
  const [classification, setClassification] = useState<'1v1' | 'team'>('1v1');
  const [chungName, setChungName] = useState('');
  const [hongName, setHongName] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const loadBucket = async (g: string, a: string, w: string) => {
    setLoading(true);
    try {
      const t = await getOrCreateCategoryTournament({ gender: g, ageGroup: a, weightCategory: w });
      setTournament(t);
      if (t) setMatches(await listCategoryMatches(t.id));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (gender && ageGroup && weightCategory) {
      loadBucket(gender, ageGroup, weightCategory);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gender, ageGroup, weightCategory]);

  const weightOptions = gender && ageGroup ? getAllWeightCategories(gender, ageGroup) : [];

  const handleAddWeight = () => {
    if (!gender || !ageGroup || !newWeight.trim()) return;
    addCustomWeightCategory(gender, ageGroup, newWeight.trim());
    setWeightCategory(newWeight.trim());
    setNewWeight('');
    setAddingWeight(false);
    setStep('matches');
  };

  const handleGenerate = async () => {
    if (!gender || !ageGroup || !weightCategory) return;
    if (!chungName.trim() || !hongName.trim()) {
      setGenerateError('أدخل اسمي اللاعبين (أو الفريقين) قبل التوليد.');
      return;
    }
    setGenerating(true);
    setGenerateError(null);
    try {
      const result = await quickAddMatch({
        gender, ageGroup, weightCategory, classification, chungName, hongName,
      });
      if (!result) {
        setGenerateError('تعذّر إنشاء المباراة. حاول مجدداً.');
        return;
      }
      setChungName('');
      setHongName('');
      setShowGenerate(false);
      if (tournament) setMatches(await listCategoryMatches(tournament.id));
      onMatchCreated?.(result);
    } finally {
      setGenerating(false);
    }
  };

  const ageLabel = (v: string | null) => AGE_GROUPS.find(a => a.value === v)?.label || v || '';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-primary/30 bg-[#0c0c14] p-4">
        {/* Header */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step !== 'gender' && (
              <button
                type="button"
                onClick={() => {
                  if (step === 'age') { setStep('gender'); setGender(null); }
                  else if (step === 'weight') { setStep('age'); setAgeGroup(null); }
                  else if (step === 'matches') { setStep('weight'); setWeightCategory(null); setTournament(null); setMatches([]); }
                }}
                className="text-white/50 hover:text-white/80"
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <h5 className="font-display font-black text-sm tracking-wide text-primary">مكتبة الفئات والأوزان</h5>
          </div>
          <button type="button" onClick={onClose} className="text-white/60"><X size={16} /></button>
        </div>

        {/* Breadcrumb */}
        <div className="mb-4 flex flex-wrap gap-1 text-[10px] text-white/50">
          {gender && <span className="rounded-full bg-white/5 px-2 py-0.5">{gender === 'male' ? 'ذكور' : 'إناث'}</span>}
          {ageGroup && <span className="rounded-full bg-white/5 px-2 py-0.5">{ageLabel(ageGroup)}</span>}
          {weightCategory && <span className="rounded-full bg-primary/20 px-2 py-0.5 text-primary">{weightCategory}</span>}
        </div>

        {/* Step 1: Gender */}
        {step === 'gender' && (
          <div className="grid grid-cols-2 gap-3">
            {(['male', 'female'] as const).map(g => (
              <button
                key={g}
                type="button"
                onClick={() => { setGender(g); setStep('age'); }}
                className="rounded-xl border border-white/10 bg-white/5 py-6 text-sm font-black text-white/90 hover:border-primary/50 hover:bg-primary/10"
              >
                {g === 'male' ? 'ذكور — Male' : 'إناث — Female'}
              </button>
            ))}
          </div>
        )}

        {/* Step 2: Age group (all categories shown, whether or not they already have data) */}
        {step === 'age' && gender && (
          <div className="grid grid-cols-2 gap-2">
            {AGE_GROUPS.map(a => (
              <button
                key={a.value}
                type="button"
                onClick={() => { setAgeGroup(a.value); setStep('weight'); }}
                className="rounded-lg border border-white/10 bg-white/5 py-3 px-2 text-xs font-bold text-white/85 hover:border-primary/50 hover:bg-primary/10"
              >
                {a.label}
              </button>
            ))}
          </div>
        )}

        {/* Step 3: Weight category */}
        {step === 'weight' && gender && ageGroup && (
          <div>
            <div className="grid grid-cols-3 gap-2">
              {weightOptions.map(w => (
                <button
                  key={w}
                  type="button"
                  onClick={() => { setWeightCategory(w); setStep('matches'); }}
                  className="rounded-lg border border-white/10 bg-white/5 py-2.5 px-1.5 text-[11px] font-bold text-white/85 hover:border-primary/50 hover:bg-primary/10"
                >
                  {w}
                </button>
              ))}
            </div>
            {!addingWeight ? (
              <button
                type="button"
                onClick={() => setAddingWeight(true)}
                className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-white/20 py-2 text-[11px] font-bold text-white/60 hover:border-primary/40 hover:text-primary"
              >
                <Plus size={13} /> إضافة وزن جديد
              </button>
            ) : (
              <div className="mt-3 flex gap-2">
                <input
                  autoFocus
                  value={newWeight}
                  onChange={e => setNewWeight(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddWeight(); }}
                  placeholder="مثال: -68kg"
                  className="flex-1 rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-primary/60"
                />
                <button type="button" onClick={handleAddWeight} className="rounded-lg bg-primary px-3 py-2 text-[11px] font-black text-black">إضافة</button>
                <button type="button" onClick={() => { setAddingWeight(false); setNewWeight(''); }} className="rounded-lg border border-white/15 px-3 py-2 text-[11px] font-black text-white/60">إلغاء</button>
              </div>
            )}
          </div>
        )}

        {/* Step 4: Matches inside the chosen weight bucket */}
        {step === 'matches' && gender && ageGroup && weightCategory && (
          <div>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-white/50">
                <Loader2 size={16} className="animate-spin" /> جارٍ التحميل…
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] text-white/50">{tournament?.name}</span>
                  <button
                    type="button"
                    onClick={() => tournament && loadBucket(gender, ageGroup, weightCategory)}
                    className="text-white/40 hover:text-white/70"
                    title="تحديث"
                  >
                    <RefreshCw size={13} />
                  </button>
                </div>

                {matches.length === 0 && (
                  <p className="mb-3 rounded-lg border border-white/10 bg-white/5 p-3 text-center text-[11px] text-white/45">
                    لا توجد مباريات محفوظة في هذا الوزن بعد.
                  </p>
                )}

                <div className="mb-3 space-y-1.5">
                  {matches.map(m => (
                    <div key={m.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                      <div className="flex items-center gap-2">
                        {m.classification === 'team' ? <Users size={13} className="text-white/40" /> : <Swords size={13} className="text-white/40" />}
                        <div className="text-[11px] text-white/85">
                          {m.matchNumber != null && <span className="ml-1 text-white/40">#{m.matchNumber}</span>}
                          {m.chungName} <span className="text-white/30">vs</span> {m.hongName}
                        </div>
                      </div>
                      <span className={`text-[9px] font-black uppercase ${m.status === 'finished' ? 'text-white/35' : 'text-[#39ff6a]'}`}>
                        {m.status === 'finished' ? 'انتهت' : m.status === 'fighting' ? 'جارية' : 'بالانتظار'}
                      </span>
                    </div>
                  ))}
                </div>

                {!showGenerate ? (
                  <button
                    type="button"
                    onClick={() => setShowGenerate(true)}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-primary py-2.5 text-xs font-black text-black"
                  >
                    <Plus size={14} /> توليد مباراة جديدة في هذا الوزن
                  </button>
                ) : (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                    <div className="mb-2 flex gap-2">
                      {(['1v1', 'team'] as const).map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setClassification(c)}
                          className={`flex-1 rounded-lg border py-1.5 text-[10px] font-black ${classification === c ? 'border-primary bg-primary/20 text-primary' : 'border-white/10 text-white/50'}`}
                        >
                          {c === '1v1' ? 'فردي (1v1)' : 'بار إيكيب (فريق)'}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={chungName}
                        onChange={e => setChungName(e.target.value)}
                        placeholder={classification === 'team' ? 'اسم الفريق الأزرق' : 'اسم اللاعب (تشونغ)'}
                        className="rounded-lg border border-white/15 bg-black/30 px-2.5 py-2 text-[11px] text-white outline-none focus:border-primary/60"
                      />
                      <input
                        value={hongName}
                        onChange={e => setHongName(e.target.value)}
                        placeholder={classification === 'team' ? 'اسم الفريق الأحمر' : 'اسم اللاعب (هونغ)'}
                        className="rounded-lg border border-white/15 bg-black/30 px-2.5 py-2 text-[11px] text-white outline-none focus:border-primary/60"
                      />
                    </div>
                    <p className="mt-2 text-[10px] text-white/40">
                      البطولة، الجنس، الفئة العمرية والوزن تُملأ تلقائياً — فقط أدخل الأسماء.
                    </p>
                    {generateError && <p className="mt-1 text-[10px] font-bold text-red-400">{generateError}</p>}
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={generating}
                        onClick={handleGenerate}
                        className="flex-1 rounded-lg bg-primary py-2 text-xs font-black text-black disabled:opacity-50"
                      >
                        {generating ? 'جارٍ التوليد…' : 'GENERATE'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowGenerate(false); setGenerateError(null); }}
                        className="flex-1 rounded-lg border border-white/15 py-2 text-xs font-black text-white/60"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
