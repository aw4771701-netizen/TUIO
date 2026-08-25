import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { useMatch, canManuallyChangePlayer } from '@/context/MatchContext';
import { formatTime, getCurrentRoundScore, getRotationEntryForRound, buildPoolStatsIncrements, pickPoolMvp } from '@/lib/match-engine';
import { toast } from 'sonner';
import { analyzeTiebreaker } from '@/lib/ai-tiebreaker';
import { createIdempotencyGuard } from '@/lib/idempotency-guard';
import { PlayerColor, ScoreType, SCORE_LABELS, SCORE_VALUES, MatchStage, MATCH_STAGE_LABELS } from '@/types/tkd';
import { supabase } from '@/integrations/supabase/client';
import { loadTournamentLocal, saveTournamentLocal, isLocalTournamentId } from '@/lib/tournament-local';
import { syncParEquipeTournamentArchive } from '@/lib/par-equipe-tournament-archive';
import { saveMatchLocal } from '@/lib/match-local';
import { recordPlacements } from '@/lib/tournament-placements';
import { exportMatchPDF } from '@/lib/pdf-export';
import { useI18n } from '@/lib/i18n';
import TournamentBar from './TournamentBar';
import MatchStrip from './MatchStrip';
import { computeLeagueStandingsDisplay } from '@/lib/league-standings';
import PublicScoreboard from './PublicScoreboard';
import { sounds, soundSettings } from '@/lib/sounds';
import FlagImage from './FlagImage';
import {
  Play, Pause, SkipForward, RotateCcw, Video, AlertTriangle,
  Stethoscope, Minus, Zap, Hand, Target, CircleDot, Brain, ArrowLeftRight,
  Link2, QrCode, FileText, Shield, Monitor, Keyboard, Clock, FastForward,
  MinusCircle, PlusCircle, Settings2, Search, Check, X, FlaskConical, Eye, EyeOff, ClipboardList, Bell, Wifi, WifiOff, Trophy, ListOrdered, Volume2, VolumeX
} from 'lucide-react';
import ResultView from './ResultView';
import MainRefereeCallPanel from './MainRefereeCallPanel';
import { getChannel, teardownChannel, getConnectionMode, setConnectionMode, ConnectionMode } from '@/lib/localChannel';
import * as localWifi from '@/lib/localWifiCentral';
import { getQueuedMatchForMat, claimQueuedMatch } from '@/lib/mat-queue';
import { getAssignedMatNumber } from '@/lib/mat-status';


import { PunchIcon, TrunkKickIcon, HeadKickIcon, SpinKickIcon } from './ScoreIcons';

const SCORE_ICONS: Record<string, React.ReactNode> = {
  punch: <PunchIcon size={14} />,
  trunk_kick: <TrunkKickIcon size={14} />,
  head_kick: <HeadKickIcon size={14} />,
  turning_kick: <SpinKickIcon size={14} />,
  turning_head: <SpinKickIcon size={14} />,
  manual: <PlusCircle size={14} />,
  gamjeom: <AlertTriangle size={14} />,
};

const DEFAULT_KEY_MAP: Record<string, string> = {
  'chung_punch': 'q', 'chung_trunk_kick': 'w', 'chung_head_kick': 'e',
  'chung_turning_kick': 'r', 'chung_turning_head': 't', 'chung_gamjeom': 'g', 'chung_undo': 'z',
  'hong_punch': 'u', 'hong_trunk_kick': 'i', 'hong_head_kick': 'o',
  'hong_turning_kick': '[', 'hong_turning_head': ']', 'hong_gamjeom': 'h', 'hong_undo': 'x',
  'start_pause': ' ', 'kyeshi': 'k', 'doctor': 'd', 'ivr_chung': 'v', 'ivr_hong': 'n', 'reset': 'escape',
};

const ScoreButton = ({ label, points, onClick, color, type, shortcut }: {
  label: string; points: number; onClick: () => void; color: PlayerColor; type: string; shortcut?: string;
}) => (
  <button onClick={onClick}
    className={`px-3 py-2 rounded-lg font-semibold text-sm transition-all active:scale-95 relative ${
      color === 'chung' ? 'btn-chung' : 'btn-hong'
    }`}>
    {shortcut && <span className="absolute top-0.5 right-1 text-[8px] opacity-40 font-mono">{shortcut.toUpperCase()}</span>}
    <div className="flex items-center justify-center gap-1 text-xs opacity-80">
      {SCORE_ICONS[type]} {label}
    </div>
    <span className="block text-lg font-display">+{points}</span>
  </button>
);

const GamjeomCircles = ({ count, max }: { count: number; max: number }) => {
  const { t } = useI18n();
  return (
  <div className="flex items-center gap-1">
    <span className="text-xs text-[hsl(var(--muted-foreground))] mr-1">{t('gamLabel')}</span>
    {Array.from({ length: Math.min(max, 10) }, (_, i) => (
      <div key={i} className={`w-3 h-3 rounded-full transition-all ${
        i < count ? 'bg-[hsl(var(--warning))] shadow-[0_0_6px_hsl(var(--warning)/0.6)]' : 'bg-[hsl(var(--muted))]'
      }`} />
    ))}
  </div>
  );
};

const RoundWinCircles = ({ color, roundWinners, totalRounds }: { color: PlayerColor; roundWinners: { round: number; winner: string }[]; totalRounds: number }) => (
  <div className="flex gap-1 mt-1">
    {Array.from({ length: totalRounds }, (_, i) => {
      const rw = roundWinners.find(r => r.round === i + 1);
      const won = rw?.winner === color;
      return (
        <div key={i} className={`w-4 h-4 rounded-full transition-all duration-500 ${
          won
            ? color === 'chung'
              ? 'bg-[hsl(var(--chung))] shadow-[0_0_8px_hsl(var(--chung)/0.6)]'
              : 'bg-[hsl(var(--hong))] shadow-[0_0_8px_hsl(var(--hong)/0.6)]'
            : 'bg-[hsl(var(--muted))]'
        }`} />
      );
    })}
  </div>
);

const PlayerPanel = ({ color, keyMap }: { color: PlayerColor; keyMap: Record<string, string> }) => {
  const { state, dispatch } = useMatch();
  const { t } = useI18n();
  const player = state[color];
  const isChung = color === 'chung';
  const roundScore = getCurrentRoundScore(state, color);

  const scoreTypes: { type: ScoreType; label: string; points: number; key: string }[] = [
    { type: 'punch', label: 'Punch', points: 1, key: `${color}_punch` },
    { type: 'trunk_kick', label: 'Body', points: 2, key: `${color}_trunk_kick` },
    { type: 'head_kick', label: 'Head', points: 3, key: `${color}_head_kick` },
    { type: 'turning_kick', label: 'Turn Body', points: 4, key: `${color}_turning_kick` },
    { type: 'turning_head', label: 'Turn Head', points: 5, key: `${color}_turning_head` },
  ];

  const handleScore = (type: ScoreType) => {
    sounds.scoreSound(type);
    dispatch({ type: 'ADD_SCORE', player: color, scoreType: type });
  };

  return (
    <div className={`flex flex-col items-center gap-3 p-4 rounded-2xl border-2 ${
      isChung ? 'border-[hsl(var(--chung))]/50 bg-[hsl(var(--chung))]/5' : 'border-[hsl(var(--hong))]/50 bg-[hsl(var(--hong))]/5'
    }`}>
      <div className="text-center">
        <div className={`text-xs font-bold uppercase tracking-wider ${isChung ? 'text-[hsl(var(--chung))]' : 'text-[hsl(var(--hong))]'}`}>
          {isChung ? 'CHUNG (청)' : 'HONG (홍)'}
        </div>
        <div className="text-[hsl(var(--foreground))] font-semibold text-sm mt-1 truncate max-w-[140px] flex items-center gap-1 justify-center">
          <FlagImage code={player.player.nationality} size={32} className="h-5 w-7" />
          {player.player.name || 'Player'}
        </div>
        <div className="text-[hsl(var(--muted-foreground))] text-xs">{player.player.nationality || '---'}</div>
        {player.player.club && <div className="text-[hsl(var(--primary))]/60 text-xs">{player.player.club}</div>}
      </div>

      <div className={`score-display text-6xl ${isChung ? 'text-[hsl(var(--chung))] text-glow-chung' : 'text-[hsl(var(--hong))] text-glow-hong'}`}>
        {state.config.scoreResetPerRound ? roundScore : player.totalScore}
      </div>

      <GamjeomCircles count={player.gamjeomCount} max={Math.min(state.config.gamjeomLimit, 10)} />
      <RoundWinCircles color={color} roundWinners={state.roundWinners} totalRounds={state.config.rounds} />

      <div className="flex gap-2 text-xs">
        {player.scores.slice(0, state.config.rounds).map((s, i) => (
          <div key={i} className={`px-2 py-1 rounded ${
            i === state.currentRound - 1 ? 'bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))]'
          }`}>R{i + 1}: {s.total}</div>
        ))}
      </div>

      {(state.status === 'fighting' || state.status === 'paused') && !state.ptgActive && (
        <div className="grid grid-cols-3 gap-1.5 w-full mt-2">
          {scoreTypes.map(({ type, label, points, key }) => (
            <ScoreButton key={type} label={label} points={points} color={color} type={type}
              shortcut={keyMap[key]} onClick={() => handleScore(type)} />
          ))}
          <button onClick={() => { sounds.gamjeom(); dispatch({ type: 'ADD_SCORE', player: color, scoreType: 'gamjeom' }); }}
            className="px-3 py-2 rounded-lg font-semibold text-sm bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] border border-[hsl(var(--warning))]/30 transition-all active:scale-95 relative">
            <span className="absolute top-0.5 right-1 text-[8px] opacity-40 font-mono">{(keyMap[`${color}_gamjeom`] || '').toUpperCase()}</span>
            <span className="block text-xs">{t('gamjeom')}</span>
            <span className="block text-lg font-display">⚠</span>
          </button>
          <button onClick={() => { sounds.click(); dispatch({ type: 'ADD_SCORE', player: color, scoreType: 'manual' }); }}
            title="Correction point — not attributed to any technique"
            className="px-3 py-2 rounded-lg font-semibold text-sm bg-[hsl(var(--muted-foreground))]/15 text-[hsl(var(--muted-foreground))] border border-[hsl(var(--muted-foreground))]/30 transition-all active:scale-95 relative">
            <div className="flex items-center justify-center gap-1 text-xs opacity-80">
              <PlusCircle size={14} /> Manual
            </div>
            <span className="block text-lg font-display">+1</span>
          </button>
        </div>
      )}
      {(state.status === 'fighting' || state.status === 'paused') && state.ptgActive && (
        <div className="w-full mt-2 text-center text-xs text-[hsl(var(--warning))] font-semibold py-2">
          PTG — awaiting referee confirmation, scoring locked
        </div>
      )}

      <div className="flex items-center gap-2">
        {state.events.filter(e => e.player === color && e.round === state.currentRound).length > 0 && (
          <button onClick={() => dispatch({ type: 'REMOVE_SCORE', player: color })}
            className="flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors">
            <Minus size={12} /> {t('undoLast')}
          </button>
        )}
      </div>
    </div>
  );
};

// Judge decision notification
interface JudgeNotification {
  id: string;
  judgeName: string;
  player: PlayerColor;
  type: ScoreType;
  timestamp: number;
  // Weighted voting: each side judge who has voted = weight 1; the chief
  // referee's own vote (cast via the buttons below) = weight 2. A side
  // wins once its summed weight reaches the majority of (2 + connected
  // judges) — the referee doesn't just unilaterally decide anymore.
  votes: Record<string, { decision: 'approve' | 'reject'; weight: number }>;
}

export default function OperatorScreen() {
  const { state, dispatch, setAlertActive, alertActive } = useMatch();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [roundEndCountdown, setRoundEndCountdown] = useState<number | null>(null);
  const [roundWinner, setRoundWinner] = useState<PlayerColor | null>(null);
  // The referee should always be able to see they're mid-tournament and how
  // many matches have already been played, without needing to flip back to
  // the Tournament screen — same ordered strip, read-only here.
  const [refBracket, setRefBracket] = useState<any[] | null>(null);
  const [connectedJudgeCount, setConnectedJudgeCount] = useState(0);
  const [koAnimation, setKoAnimation] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [showJudgeLink, setShowJudgeLink] = useState(false);
  const [connMode, setConnMode] = useState<ConnectionMode>(() => getConnectionMode());
  const [wifiInfo, setWifiInfo] = useState<{ port: number; ips: string[] } | null>(null);
  const [wifiJudges, setWifiJudges] = useState<{ id: string; name: string }[]>([]);
  const [wifiStatus, setWifiStatus] = useState<localWifi.WifiServerStatus | null>(null);
  const [wifiRestarting, setWifiRestarting] = useState(false);
  // The two connection modes track presence completely independently
  // (Supabase presence for Internet mode, this computer's own Wi-Fi server
  // for Local Wi-Fi mode) — every place that needs "how many judges are
  // actually connected right now" must read whichever one matches connMode,
  // never connectedJudgeCount alone, or it silently treats Wi-Fi judges as
  // absent (majority-vote math included).
  const activeJudgeCount = connMode === 'wifi' ? wifiJudges.length : connectedJudgeCount;
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [wifiQrDataUrl, setWifiQrDataUrl] = useState<string>('');
  const [sideJudgeQrDataUrl, setSideJudgeQrDataUrl] = useState<string>('');
  const [refereeName, setRefereeName] = useState<string>(() => localStorage.getItem('tkd-referee-name') || 'Referee');
  // --- Duplicate-scoring / stale-closure fix -------------------------------
  // The judge-votes channel subscription effect below used to depend on
  // [state.status, connectedJudgeCount, wifiJudges, connMode, autoApprove].
  // connectedJudgeCount and wifiJudges are BOTH set from *inside* that same
  // effect's own presence-sync handler, so every judge join/leave (or even
  // just a presence heartbeat) changed a dependency, tearing down and
  // re-subscribing the channel. Two compounding problems came from that:
  //   1. Every resubscribe cycle could leave the previous channel object
  //      still joined to the 'judge-votes' topic for a moment (Supabase's
  //      removeChannel() is async; a local Wi-Fi shim re-fetched from cache
  //      also re-attaches listeners) — so a single broadcast from a judge's
  //      phone could reach several still-live handler closures at once,
  //      each independently dispatching ADD_SCORE. Reported symptom matched
  //      exactly: one tap added the score N times, where N tracked how many
  //      resubscribe cycles had piled up since the match started.
  //   2. Each of those stacked closures freezes its OWN snapshot of
  //      `state.config.autoApproveJudgeScores` from the moment IT was
  //      created. If Auto-Approve was ever toggled on and back off again,
  //      an old, still-alive closure from the "on" period keeps applying
  //      scores immediately forever after — which is exactly what made
  //      "Require Approval" appear not to work: a zombie closure from
  //      before the toggle was flipped back was still live and still
  //      auto-approving.
  // Fix: the channel now subscribes exactly once per connMode (its only
  // real dependency — it decides which transport to use) and every
  // handler reads current values through this ref instead of closing over
  // state, so there's nothing left to go stale and nothing that forces a
  // resubscribe on ordinary state changes.
  const liveRef = useRef({
    status: state.status,
    ptgActive: state.ptgActive,
    autoApprove: state.config.autoApproveJudgeScores,
    activeJudgeCount,
    refereeName,
  });
  useEffect(() => {
    liveRef.current = {
      status: state.status,
      ptgActive: state.ptgActive,
      autoApprove: state.config.autoApproveJudgeScores,
      activeJudgeCount,
      refereeName,
    };
  });
  // Belt-and-suspenders idempotency guard: even after the fix above, a
  // single judge vote/request should never be able to add a score twice.
  // Every vote.id that has actually resulted in an ADD_SCORE dispatch gets
  // recorded here first — any further delivery of the same id (duplicate
  // network delivery, a leftover zombie channel that fix #1 didn't quite
  // catch, a judge phone's own retry, React StrictMode's dev-only double
  // effect invocation, etc.) is a no-op. Capped so a whole day-long
  // tournament doesn't grow this unboundedly.
  // Belt-and-suspenders idempotency guard: even after the fix above, a
  // single judge vote/request should never be able to add a score twice.
  // Extracted to src/lib/idempotency-guard.ts (item #11) so the logic
  // itself has unit tests independent of this component.
  const voteGuardRef = useRef(createIdempotencyGuard(500));
  const markVoteProcessed = (id: string): boolean => voteGuardRef.current.markProcessed(id);
  const [showAIPrompt, setShowAIPrompt] = useState(false);
  const [showKomz, setShowKomz] = useState<PlayerColor | null>(null);
  // Global mute toggle for this device (Operator tab) — persisted in
  // localStorage via soundSettings, mirrored here just so the icon re-renders.
  const [isMuted, setIsMuted] = useState(() => soundSettings.isMuted());
  useEffect(() => { const unsub = soundSettings.subscribe(s => setIsMuted(s.muted)); return () => { unsub(); }; }, []);
  const [winnerCountdown, setWinnerCountdown] = useState<number | null>(null);
  const [poolMvpLoading, setPoolMvpLoading] = useState(false);
  const [showKeyboardMap, setShowKeyboardMap] = useState(false);
  const [showMiniPreview, setShowMiniPreview] = useState(false);
  const [previewPos, setPreviewPos] = useState<{ x: number; y: number } | null>(() => {
    // Remember where the referee last dragged this to, across app restarts.
    try {
      const saved = localStorage.getItem('kyorugi_preview_pos');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  }); // null = default bottom-right corner
  const previewDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [savedTime, setSavedTime] = useState<number | null>(null);
  const [showRefereeDecision, setShowRefereeDecision] = useState(false);
  const [refereeDecisionRound, setRefereeDecisionRound] = useState(0);
  const [showMatchSelector, setShowMatchSelector] = useState(false);
  const [showResultView, setShowResultView] = useState(false);
  const [resultViewFocusMatch, setResultViewFocusMatch] = useState<number | undefined>(undefined);
  const [subInputName, setSubInputName] = useState('');
  const [matchSelectorData, setMatchSelectorData] = useState<any[]>([]);
  const [savedMatchesData, setSavedMatchesData] = useState<any[]>([]);
  const [ivrDecision, setIvrDecision] = useState<'accept' | 'reject' | null>(null);
  const [judgeNotifications, setJudgeNotifications] = useState<JudgeNotification[]>([]);
  const [kyeshiResumeOption, setKyeshiResumeOption] = useState(false);
  const [keyMap, setKeyMap] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('tkd-keymap');
    const map: Record<string, string> = saved ? JSON.parse(saved) : { ...DEFAULT_KEY_MAP };
    // One-time migration: Enter/Return can no longer be assigned to a
    // match action (see handleKeyCapture) — if an older saved config still
    // has it, fall back to that action's default key so the shortcut
    // actually works and the Settings screen doesn't show a dead binding.
    let migrated = false;
    for (const action of Object.keys(map)) {
      if (map[action]?.toLowerCase() === 'enter' || map[action]?.toLowerCase() === 'return') {
        map[action] = DEFAULT_KEY_MAP[action] ?? map[action];
        migrated = true;
      }
    }
    if (migrated) localStorage.setItem('tkd-keymap', JSON.stringify(map));
    return map;
  });
  const [editingKey, setEditingKey] = useState<string | null>(null);

  // Save keymap
  useEffect(() => {
    localStorage.setItem('tkd-keymap', JSON.stringify(keyMap));
  }, [keyMap]);

  // Local Network (Wi-Fi) judge connections — fetch this computer's LAN
  // address(es) once so the operator can read them out to judges, and keep
  // the connected-judges list in sync.
  // IMPORTANT: state.connectedJudgeCount (read by the public/audience
  // screen's "Judges Present" indicator) was previously only ever updated
  // from the Supabase Presence 'sync' handler below, which never fires in
  // Wi-Fi mode. That left the audience screen's judges-present counter
  // stuck at 0 (and stuck red) even after a judge successfully connected
  // over local Wi-Fi and the Operator screen itself showed the connection
  // fine (it reads wifiJudges.length, a separate local variable). We now
  // dispatch SET_CONNECTED_JUDGES here too, whenever wifi mode is active,
  // so the audience screen stays in sync regardless of which transport is
  // in use.
  useEffect(() => {
    localWifi.getServerInfo().then(setWifiInfo);
    const judges = localWifi.getConnectedJudges();
    setWifiJudges(judges);
    if (connMode === 'wifi') dispatch({ type: 'SET_CONNECTED_JUDGES', count: judges.length });
    return localWifi.onPresenceChange(() => {
      const updated = localWifi.getConnectedJudges();
      setWifiJudges(updated);
      if (connMode === 'wifi') dispatch({ type: 'SET_CONNECTED_JUDGES', count: updated.length });
    });
  }, [connMode]);

  // Health of the local Wi-Fi server itself (bound & listening / still
  // starting / failed-and-retrying). Previously a bind failure (e.g. the
  // port still held by a just-closed previous instance) failed completely
  // silently — the operator had no way to know judge phones couldn't
  // possibly connect until one of them reported it. Now surfaced live.
  useEffect(() => {
    if (connMode !== 'wifi') return;
    localWifi.getServerStatus().then(s => s && setWifiStatus(s));
    return localWifi.onServerStatusChange(setWifiStatus);
  }, [connMode]);

  // Auto-refresh the displayed IP/QR the instant this computer's own
  // address changes (new network, new DHCP lease, hotspot toggled) — no
  // more relying on the operator noticing and pressing "Re-check" while a
  // judge phone silently can't connect to the now-stale address.
  useEffect(() => {
    if (connMode !== 'wifi') return;
    return localWifi.onServerInfoChange(setWifiInfo);
  }, [connMode]);

  const handleSetConnMode = (mode: ConnectionMode) => {
    setConnectionMode(mode);
    setConnMode(mode);
  };

  // Listen for judge alerts & score requests
  useEffect(() => {
    // `channel` is assigned from the plain getChannel() call first, then
    // chained — NOT `const channel = getChannel(...).on(...)...subscribe()`
    // as one statement. .subscribe() below can fire the 'presence'/'sync'
    // handler synchronously (see localChannel.ts), and that handler reads
    // `channel.presenceState()`; if the whole chain were one statement,
    // that read would land inside `channel`'s own not-yet-initialized
    // temporal dead zone — a "Cannot access 'channel' before
    // initialization" crash, which is exactly what happened here.
    const channel = getChannel('judge-votes');
    channel
      .on('presence', { event: 'sync' }, () => {
        // Presence state is keyed by judgeId; count distinct judges connected
        // (not connections — one judge could theoretically have 2 tabs open,
        // but keying by judgeId keeps the count meaningful either way).
        const n = Object.keys(channel.presenceState()).length;
        setConnectedJudgeCount(n);
        dispatch({ type: 'SET_CONNECTED_JUDGES', count: n });
      })
      .on('broadcast', { event: 'judge-alert' }, () => {
        setAlertActive(true);
        sounds.error();
      })
      .on('broadcast', { event: 'pause-request' }, () => {
        if (liveRef.current.status === 'fighting') {
          dispatch({ type: 'PAUSE' });
          sounds.kallyeo();
        }
      })
      .on('broadcast', { event: 'substitution-request' }, (payload) => {
        // A side judge tapped their team's substitution button (Par Équipe).
        // `side` tells us which team (chung/hong) needs the swap — this
        // opens the same pending-substitution flow the operator's own
        // "Substitute" button uses, so the referee just picks/enters the
        // incoming player's name to complete it. Previously this event was
        // never listened for at all, so the phone button did nothing.
        const side = payload.payload?.side as 'chung' | 'hong' | undefined;
        if (side === 'chung' || side === 'hong') {
          if (liveRef.current.status === 'fighting') dispatch({ type: 'PAUSE' });
          dispatch({ type: 'REQUEST_SUBSTITUTION', side });
          sounds.kallyeo();
        }
      })
      .on('broadcast', { event: 'score-vote-request' }, (payload) => {
        // Show judge score request to operator for accept/reject
        const vote = payload.payload;
        if (vote && vote.status === 'pending') {
          // Auto-approve mode: skip the vote/notification entirely and
          // apply the side judge's score straight away.
          if (liveRef.current.autoApprove) {
            // Idempotency guard: this vote.id may already have been applied
            // by another still-live handler (e.g. right after a connMode
            // switch, before the old channel is fully torn down) — never
            // apply the same judge tap twice.
            if (markVoteProcessed(vote.id)) {
              if (!liveRef.current.ptgActive) {
                dispatch({ type: 'ADD_SCORE', player: vote.player, scoreType: vote.type, addedBy: 'judge', judgeId: vote.judgeName });
                sounds.success();
              }
              getChannel('judge-votes').send({
                type: 'broadcast', event: 'score-vote-result',
                payload: { id: vote.id, status: 'approved', player: vote.player, type: vote.type, judgeName: vote.judgeName, refereeName: liveRef.current.refereeName },
              });
            }
            return;
          }
          setJudgeNotifications(prev => {
            const exists = prev.find(n => n.id === vote.id);
            if (exists) return prev;
            return [...prev, {
              id: vote.id,
              judgeName: vote.judgeName,
              player: vote.player,
              type: vote.type,
              timestamp: vote.timestamp,
              votes: vote.votes || {},
            }];
          });
          sounds.click();
        }
      })
      .on('broadcast', { event: 'score-vote-update' }, (payload) => {
        // A side judge cast/changed their vote — merge it into our local
        // tally for that request. Whoever's vote tips the weighted majority
        // (2 for the referee + 1 per connected judge) resolves it, so this
        // can also happen here even before the referee presses anything.
        const { id, voterId, weight, decision } = (payload.payload || {}) as { id?: string; voterId?: string; weight?: number; decision?: 'approve' | 'reject' };
        if (!id || !voterId) return;
        setJudgeNotifications(prev => prev.map(n => {
          if (n.id !== id) return n;
          const votes: Record<string, { decision: 'approve' | 'reject'; weight: number }> = { ...n.votes, [voterId]: { decision: decision!, weight: weight ?? 0 } };
          const approveW = Object.values(votes).filter(v => v.decision === 'approve').reduce((s, v) => s + v.weight, 0);
          const rejectW = Object.values(votes).filter(v => v.decision === 'reject').reduce((s, v) => s + v.weight, 0);
          const totalW = 2 + liveRef.current.activeJudgeCount;
          const majority = Math.floor(totalW / 2) + 1;
          if (approveW >= majority || rejectW >= majority) {
            const approved = approveW >= majority;
            // Idempotency guard — see comment above. Reaching majority is
            // itself re-computed from scratch on every duplicate delivery
            // of the same update, so without this guard a stacked/zombie
            // handler could dispatch ADD_SCORE again for a request that
            // was already resolved.
            if (markVoteProcessed(id)) {
              if (approved && !liveRef.current.ptgActive) {
                dispatch({ type: 'ADD_SCORE', player: n.player, scoreType: n.type, addedBy: 'judge', judgeId: n.judgeName });
                sounds.success();
              } else if (!approved) {
                sounds.error();
              }
              getChannel('judge-votes').send({
                type: 'broadcast', event: 'score-vote-result',
                payload: { id: n.id, status: approved ? 'approved' : 'rejected', player: n.player, type: n.type, judgeName: n.judgeName, refereeName: liveRef.current.refereeName },
              });
            }
            return null as any; // filtered out below
          }
          return { ...n, votes };
        }).filter(Boolean));
      })
      .subscribe();
    return () => { teardownChannel(channel); };
    // Deliberately just [connMode]: this channel must be re-created when the
    // transport itself changes (Internet <-> local Wi-Fi), but nothing else
    // — every other piece of state the handlers need is read live through
    // `liveRef` above instead of being closed over, specifically so that
    // ordinary state changes (score, judge count, round status, the
    // Auto-Approve toggle, ...) never tear down and re-subscribe this
    // channel. See the long comment above `liveRef` for why that resubscribe
    // churn was the root cause of both the duplicate-scoring bug and
    // "Require Approval" silently not being honored.
  }, [connMode]);

  // Status sounds
  useEffect(() => {
    if (state.status === 'fighting') sounds.shijak();
    if (state.status === 'paused') sounds.kallyeo();
    if (state.status === 'rest') sounds.endRound();
    if (state.status === 'finished') sounds.winner();
    if (state.status === 'doctor') sounds.doctor();
    if (state.status === 'kyeshi') sounds.kyeshi();
    if (state.status === 'ivr') sounds.ivr();
  }, [state.status]);

  // Countdown warning sounds — fire once each when the clock crosses 30s
  // and 10s remaining, and a distinct beep at 0 (time's up). Refs track the
  // last remaining-time we saw so a single crossing only ever beeps once,
  // even though timeRemaining changes every second.
  const last30WarnRef = useRef<string | null>(null);
  const last10WarnRef = useRef<string | null>(null);
  const lastZeroWarnRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== 'fighting') return;
    const key = `${state.currentRound}`;
    if (state.timeRemaining <= 30 && state.timeRemaining > 29 && last30WarnRef.current !== key) {
      last30WarnRef.current = key;
      sounds.countdown();
    }
    if (state.timeRemaining <= 10 && state.timeRemaining > 9 && last10WarnRef.current !== key) {
      last10WarnRef.current = key;
      sounds.gamjeom(); // distinct double-beep so it's not confused with the 30s warning
    }
    if (state.timeRemaining <= 0 && lastZeroWarnRef.current !== key) {
      lastZeroWarnRef.current = key;
      sounds.matchEnd();
    }
  }, [state.timeRemaining, state.status, state.currentRound]);

  // Round end: check for tie → show referee decision dialog
  useEffect(() => {
    if (state.status === 'rest' && roundEndCountdown === null && !showRefereeDecision) {
      const prevRound = state.currentRound - 1;
      if (prevRound > 0) {
        const cs = state.chung.scores[prevRound - 1]?.total || 0;
        const hs = state.hong.scores[prevRound - 1]?.total || 0;
        if (cs !== hs) {
          setRoundWinner(cs > hs ? 'chung' : 'hong');
          setRoundEndCountdown(5);
        } else {
          const result = analyzeTiebreaker(state, prevRound);
          setAiResult(result);
          setRefereeDecisionRound(prevRound);
          setShowRefereeDecision(true);
          sounds.success();
        }
      }
    }
  }, [state.status]);

  useEffect(() => {
    if (roundEndCountdown === null) return;
    if (roundEndCountdown <= 0) { setRoundEndCountdown(null); setRoundWinner(null); return; }
    const t = setTimeout(() => setRoundEndCountdown(prev => (prev ?? 1) - 1), 1000);
    return () => clearTimeout(t);
  }, [roundEndCountdown]);

  // Per-device mat assignment: every physical operator computer can be
  // permanently assigned to one mat in Admin. We only fill an empty match
  // state here; an explicitly queued/assigned match remains authoritative.
  useEffect(() => {
    const assigned = getAssignedMatNumber();
    if (assigned && state.matNumber !== assigned) {
      dispatch({ type: 'SET_MATCH_INFO', matNumber: assigned });
    }
  }, [state.matNumber, dispatch]);

  // Winner auto-advance
  useEffect(() => {
    if (state.status === 'finished' && state.result && winnerCountdown === null) {
      setWinnerCountdown(10);
    }
  }, [state.status]);

  useEffect(() => {
    if (winnerCountdown === null) return;
    if (winnerCountdown <= 0) {
      setWinnerCountdown(null);
      const tournamentId = state.tournamentId;
      const matNumber = state.matNumber;
      (async () => {
        const queued = matNumber ? await getQueuedMatchForMat(matNumber) : null;
        const assigned = queued && (!tournamentId || queued.tournament_id === tournamentId) ? await claimQueuedMatch(matNumber!) : null;
        dispatch({ type: 'RESET' });
        if (tournamentId) {
          navigate('/tournament', { state: {
            continueTournamentId: tournamentId,
            autoStartNext: !assigned,
            assignedMatch: assigned || undefined,
            matNumber,
          }});
        }
      })();
      return;
    }
    const timer = setTimeout(() => setWinnerCountdown(prev => (prev ?? 1) - 1), 1000);
    return () => clearTimeout(timer);
  }, [winnerCountdown]);

  // Advance the bracket: when a bracket-linked match finishes, record the
  // winner in that slot and slot them into the next round's match so the
  // tournament keeps going without any manual bracket editing. Works off the
  // local cache for local-only tournaments (or as a fallback if the cloud
  // read/write fails), and off Supabase otherwise.
  useEffect(() => {
    if (state.status !== 'finished' || !state.result || !state.tournamentId || !state.bracketMatchId) return;
    (async () => {
      const tournamentId = state.tournamentId!;
      const advance = (bd: any): any => {
        if (!bd) return null;
        if (bd.mode === 'league' && bd.league) {
          const league: any[] = bd.league;
          const match = league.find((m: any) => m.id === state.bracketMatchId);
          if (!match || match.winner) return null; // already recorded once
          match.winner = state.result!.winner;
          match.score = `${state.chung.totalScore}-${state.hong.totalScore}`;
          return { ...bd, league };
        }
        if (!bd.bracket) return null;
        const bracket: any[] = bd.bracket;
        const match = bracket.find((m: any) => m.id === state.bracketMatchId);
        if (!match || match.winner) return null; // already advanced once
        const winnerPlayer = state.result!.winner === 'chung' ? match.player1 : match.player2;
        const loserPlayer = state.result!.winner === 'chung' ? match.player2 : match.player1;
        match.winner = state.result!.winner;
        if (match.nextMatchId && winnerPlayer) {
          const nextMatch = bracket.find((m: any) => m.id === match.nextMatchId);
          if (nextMatch) {
            if (!nextMatch.player1) nextMatch.player1 = winnerPlayer;
            else if (!nextMatch.player2) nextMatch.player2 = winnerPlayer;
          }
        }
        // MEDAL / TOURNAMENT-PLACEMENT POINTS (see tournament-placements.ts):
        // an empty nextMatchId means this WAS the bracket final — the exact,
        // already-existing signal this app has for "the tournament is over".
        // Gold = this match's winner, silver = its loser. Bronze (double
        // bronze, WT rule) = the losers of whichever two matches fed into
        // this final, if the bracket data still has them (semifinal losers
        // aren't otherwise recorded anywhere once the winner advances).
        if (!match.nextMatchId && winnerPlayer && loserPlayer) {
          const semisFeedingFinal = bracket.filter((m: any) => m.nextMatchId === match.id && m.winner);
          const bronzePlayers: any[] = semisFeedingFinal
            .map((m: any) => (m.winner === 'chung' ? m.player2 : m.player1))
            .filter(Boolean);
          const medals: { club: string; medal: 'gold' | 'silver' | 'bronze'; playerName: string }[] = [
            { club: (winnerPlayer.club || '').trim(), medal: 'gold', playerName: winnerPlayer.name },
            { club: (loserPlayer.club || '').trim(), medal: 'silver', playerName: loserPlayer.name },
            ...bronzePlayers.map((p: any) => ({ club: (p.club || '').trim(), medal: 'bronze' as const, playerName: p.name })),
          ];
          recordPlacements({
            tournamentId,
            tournamentName: state.tournamentName || state.competitionName || 'Tournament',
            weightCategory: state.weightCategory ?? null,
            ageGroup: state.ageGroup ?? null,
            gender: null,
            medals,
          });
        }
        return { ...bd, bracket };
      };

      if (isLocalTournamentId(tournamentId)) {
        const rec = loadTournamentLocal(tournamentId);
        if (!rec) return;
        const updatedBd = advance(rec.bracket_data);
        if (updatedBd) saveTournamentLocal({ ...rec, bracket_data: updatedBd });
        if (state.config.competitionMode === 'par_equipe') syncParEquipeTournamentArchive(tournamentId);
        return;
      }

      try {
        const { data: t } = await supabase.from('tournaments').select('*').eq('id', tournamentId).single();
        const updatedBd = advance(t?.bracket_data);
        if (updatedBd) await supabase.from('tournaments').update({ bracket_data: updatedBd }).eq('id', tournamentId);
        if (state.config.competitionMode === 'par_equipe') syncParEquipeTournamentArchive(tournamentId);
      } catch (err) {
        // Cloud unreachable — fall back to whatever local cache exists so the
        // tournament can still continue instead of stalling silently.
        console.warn('Cloud bracket advance failed, trying local cache:', err);
        const rec = loadTournamentLocal(tournamentId);
        if (rec) {
          const updatedBd = advance(rec.bracket_data);
          if (updatedBd) saveTournamentLocal({ ...rec, bracket_data: updatedBd });
          if (state.config.competitionMode === 'par_equipe') syncParEquipeTournamentArchive(tournamentId);
        }
      }
    })();
  }, [state.status]);

  // Load this tournament's bracket/league just so the referee can see the
  // ordered match strip (read-only here — starting matches still happens
  // from the Tournament screen). Re-runs when we enter/leave a tournament
  // match and right after a match finishes, so the "played" count stays
  // current. League round-robin matches have no bracket rounds, so they're
  // normalized into the same MatchStripMatch shape (round omitted).
  //
  // League tournaments also get their standings table computed here and
  // broadcast to the public screen (state.leagueStandings) — recomputed on
  // the same triggers, so a finished match's win/diff updates the table
  // automatically without any separate save step.
  useEffect(() => {
    const tournamentId = state.tournamentId;
    if (!tournamentId) { setRefBracket(null); dispatch({ type: 'SET_LEAGUE_STANDINGS', standings: undefined }); return; }
    const normalize = (bd: any): any[] | null => {
      if (!bd) return null;
      if (bd.mode === 'league' && bd.league) {
        if (bd.league.length > 0) {
          dispatch({ type: 'SET_LEAGUE_STANDINGS', standings: computeLeagueStandingsDisplay(bd.league) });
        }
        return bd.league.map((m: any) => ({ id: m.id, player1: m.player1, player2: m.player2, winner: m.winner }));
      }
      dispatch({ type: 'SET_LEAGUE_STANDINGS', standings: undefined });
      return bd.bracket ?? null;
    };
    (async () => {
      if (isLocalTournamentId(tournamentId)) {
        const rec = loadTournamentLocal(tournamentId);
        setRefBracket(normalize(rec?.bracket_data));
        return;
      }
      try {
        const { data: t } = await supabase.from('tournaments').select('bracket_data').eq('id', tournamentId).single();
        setRefBracket(normalize(t?.bracket_data));
      } catch {
        setRefBracket(null);
      }
    })();
  }, [state.tournamentId, state.status]);

  // Save match on finish — guarded by match id so a repeated FINISH/Reveal
  // sequence cannot write the same final result or pool statistics twice.
  const finishedMatchPersistedRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status === 'finished' && state.result) {
      if (finishedMatchPersistedRef.current === state.id) return;
      finishedMatchPersistedRef.current = state.id;
      const HEAD_TYPES = new Set(['head_kick', 'turning_head']);
      const TRUNK_TYPES = new Set(['punch', 'trunk_kick', 'turning_kick']);
      const sumFor = (color: 'chung' | 'hong', types: Set<string>) =>
        state.events.filter(e => e.player === color && types.has(e.type)).reduce((sum, e) => sum + e.points, 0);
      saveMatchLocal({
        id: crypto.randomUUID(),
        competition_name: state.competitionName || '',
        match_number: state.matchNumber || 0,
        mat_number: state.matNumber || null,
        weight_category: state.weightCategory || null,
        gender: state.gender || null,
        age_group: state.ageGroup || null,
        match_stage: state.matchStage || null,
        chung_name: state.chung.player.name,
        hong_name: state.hong.player.name,
        chung_nationality: state.chung.player.nationality,
        hong_nationality: state.hong.player.nationality,
        chung_club: state.chung.player.club || null,
        hong_club: state.hong.player.club || null,
        chung_score: state.chung.totalScore,
        hong_score: state.hong.totalScore,
        chung_gamjeom: state.chung.gamjeomCount,
        hong_gamjeom: state.hong.gamjeomCount,
        chung_head_points: sumFor('chung', HEAD_TYPES),
        chung_trunk_points: sumFor('chung', TRUNK_TYPES),
        hong_head_points: sumFor('hong', HEAD_TYPES),
        hong_trunk_points: sumFor('hong', TRUNK_TYPES),
        status: 'finished',
        winner: state.result.winner,
        win_method: state.result.method,
        finished_at: new Date().toISOString(),
        rounds_data: state.chung.scores.slice(0, state.config.rounds).map((s, i) => ({
          round: i + 1, chung: s.total, hong: state.hong.scores[i]?.total || 0,
        })),
        round_winners: state.roundWinners,
        tournament_id: state.tournamentId || null,
        competition_mode: state.config.competitionMode || null,
        team_names: state.teamNames || null,
        team_logos: state.teamLogos || null,
        club_logos: state.clubLogos || null,
        team_country: state.teamCountry || null,
        team_roster: state.teamRoster || null,
      });
      supabase.from('matches').insert({
        competition_name: state.competitionName || '',
        match_number: state.matchNumber || 0,
        mat_number: state.matNumber || null,
        weight_category: state.weightCategory || '',
        gender: state.gender || null,
        age_group: state.ageGroup || null,
        match_stage: state.matchStage || null,
        chung_name: state.chung.player.name,
        hong_name: state.hong.player.name,
        chung_nationality: state.chung.player.nationality,
        hong_nationality: state.hong.player.nationality,
        chung_score: state.chung.totalScore,
        hong_score: state.hong.totalScore,
        chung_gamjeom: state.chung.gamjeomCount,
        hong_gamjeom: state.hong.gamjeomCount,
        chung_head_points: sumFor('chung', HEAD_TYPES),
        chung_trunk_points: sumFor('chung', TRUNK_TYPES),
        hong_head_points: sumFor('hong', HEAD_TYPES),
        hong_trunk_points: sumFor('hong', TRUNK_TYPES),
        winner: state.result.winner,
        win_method: state.result.method,
        rounds_data: state.chung.scores.slice(0, state.config.rounds).map((s, i) => ({
          round: i + 1, chung: s.total, hong: state.hong.scores[i]?.total || 0,
        })) as any,
        round_winners: state.roundWinners as any,
        status: 'finished',
        finished_at: new Date().toISOString(),
        config: state.config as any,
        tournament_id: state.tournamentId || null,
        competition_mode: state.config.competitionMode || null,
        team_names: state.teamNames || null,
        team_logos: state.teamLogos || null,
        club_logos: state.clubLogos || null,
        team_country: state.teamCountry || null,
        team_roster: state.teamRoster || null,
      } as any).then(() => {}, () => { /* already cached locally above */ });

      // Pool MVP ("أفضل لاعب في البولة") — feed this match's per-player
      // totals into the tournament-wide accumulator. Only meaningful for
      // Par Équipe matches (teamRoster) that belong to a real tournament
      // (tournamentId); an individual match or a local/no-tournament match
      // has no "pool" to contribute to, same gate as the MVP button below.
      if (state.teamRoster && state.tournamentId && !isLocalTournamentId(state.tournamentId)) {
        buildPoolStatsIncrements(state).forEach((row) => {
          supabase.rpc('increment_pool_player_stats', {
            p_tournament_id: state.tournamentId,
            p_team_name: row.teamName,
            p_player_name: row.playerName,
            p_nationality: row.nationality || null,
            p_player_number: row.playerNumber ?? null,
            p_photo: row.photo || null,
            p_points: row.points,
            p_gamjeom: row.gamjeom,
          }).then(() => {}, () => { /* pool totals for this match are best-effort; the match record itself is already saved above */ });
        });
      }
    }
  }, [state.status]);

  // Sync state to realtime — ONE persistent channel, subscribed once, reused
  // for every update. Recreating a channel on every state change (which used
  // to happen here, since state changes every second from the timer alone)
  // meant constantly opening and tearing down a Realtime connection — wasteful
  // at best, and a real source of instability/dropped connections for judges
  // (including the standalone Android Side Judge app) at worst.
  const syncChannelRef = useRef<any>(null);
  useEffect(() => {
    const channel = getChannel('match-sync');
    channel.subscribe();
    syncChannelRef.current = channel;
    return () => { teardownChannel(channel); syncChannelRef.current = null; };
    // See the judge-votes effect above — connMode must be a dependency so a
    // mode switch actually reopens this channel on the new transport instead
    // of silently continuing to broadcast match state on the old one.
  }, [connMode]);
  useEffect(() => {
    syncChannelRef.current?.send({ type: 'broadcast', event: 'match-state', payload: state });
  }, [state]);


  // Pool MVP ("أفضل لاعب في البولة") — unlike REVEAL_MVP (pure, synchronous,
  // computed from this match's own state), this needs a Supabase read
  // across every match in the tournament, so it can't live in the reducer.
  // Fetch here, then dispatch the plain result with SET_POOL_MVP.
  const handleRevealPoolMvp = useCallback(async () => {
    if (!state.tournamentId || isLocalTournamentId(state.tournamentId) || poolMvpLoading) return;
    setPoolMvpLoading(true);
    try {
      const { data, error } = await supabase
        .from('pool_player_stats')
        .select('*')
        .eq('tournament_id', state.tournamentId);
      if (error || !data) { toast.error('تعذّر جلب إحصائيات البولة'); return; }
      const { best, fairPlay } = pickPoolMvp(data);
      if (!best && !fairPlay) { toast.error('لا توجد بيانات بولة بعد لهذه البطولة'); return; }
      dispatch({
        type: 'SET_POOL_MVP',
        poolMvpReveal: {
          best: best ? { teamName: best.team_name, name: best.player_name, photo: best.photo || undefined, nationality: best.nationality || undefined, playerNumber: best.player_number ?? undefined, points: best.total_points, gamjeom: best.total_gamjeom, matchesPlayed: best.matches_played } : undefined,
          fairPlay: fairPlay ? { teamName: fairPlay.team_name, name: fairPlay.player_name, photo: fairPlay.photo || undefined, nationality: fairPlay.nationality || undefined, playerNumber: fairPlay.player_number ?? undefined, points: fairPlay.total_points, gamjeom: fairPlay.total_gamjeom, matchesPlayed: fairPlay.matches_played } : undefined,
          ts: Date.now(),
        },
      });
    } finally {
      setPoolMvpLoading(false);
    }
  }, [state.tournamentId, poolMvpLoading, dispatch]);

  // KEYBOARD SHORTCUTS
  useEffect(() => {
    if (editingKey) return;
    const reverseMap: Record<string, string> = {};
    Object.entries(keyMap).forEach(([action, key]) => { reverseMap[key.toLowerCase()] = action; });

    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      // Enter/Return must never trigger an in-match action (Start/Pause,
      // Kyeshi, Reset...), even if an older saved keyMap in this browser's
      // localStorage still has it assigned from before this fix — it is
      // reserved for the app's opening screen only.
      if (e.key === 'Enter' || e.key === 'Return') return;
      const key = e.key.toLowerCase();
      const action = reverseMap[key];
      if (!action) return;
      e.preventDefault();
      
      const scoreMatch = action.match(/^(chung|hong)_(punch|trunk_kick|head_kick|turning_kick|turning_head|gamjeom)$/);
      if (scoreMatch && state.ptgActive) return;
      if (scoreMatch) {
        const [, player, type] = scoreMatch;
        if (type === 'gamjeom') sounds.gamjeom(); else sounds.scoreSound(type as ScoreType);
        dispatch({ type: 'ADD_SCORE', player: player as PlayerColor, scoreType: type as ScoreType });
        return;
      }
      if (action === 'chung_undo') { dispatch({ type: 'REMOVE_SCORE', player: 'chung' }); return; }
      if (action === 'hong_undo') { dispatch({ type: 'REMOVE_SCORE', player: 'hong' }); return; }
      if (action === 'start_pause') { handleStart(); return; }
      if (action === 'kyeshi') { handleKyeshi(); return; }
      if (action === 'doctor') { dispatch({ type: 'DOCTOR_CALL' }); return; }
      if (action === 'ivr_chung') { handleIVR('chung'); return; }
      if (action === 'ivr_hong') { handleIVR('hong'); return; }
      if (action === 'reset') { dispatch({ type: 'RESET' }); setWinnerCountdown(null); return; }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [state.status, state.timeRemaining, savedTime, keyMap, editingKey]);

  const handleStart = () => {
    if (state.status === 'waiting') {
      dispatch({ type: 'START_ROUND_INTRO', next: 'START' });
    } else if (state.status === 'paused') {
      if (state.awaitingRoundStart) {
        // Every explicit START ROUND now begins with the same intro on the
        // public display. After it ends (or is skipped), the existing
        // Par Équipe player-call flow continues without the old legacy
        // animation.
        dispatch({ type: 'START_ROUND_INTRO', next: 'NEXT_ROUND' });
      } else dispatch({ type: 'RESUME' });
    } else if (state.status === 'fighting') dispatch({ type: 'PAUSE' });
  };

  const handleKyeshi = () => {
    if (state.status === 'fighting' || state.status === 'paused') {
      setSavedTime(state.timeRemaining);
    }
    dispatch({ type: 'SET_KYESHI' });
  };

  const handleResumeFromKyeshi = (fromSaved: boolean) => {
    if (fromSaved && savedTime !== null) {
      dispatch({ type: 'RESUME_FROM_KYESHI', resumeTime: savedTime });
      setSavedTime(null);
    } else {
      dispatch({ type: 'RESUME_FROM_KYESHI' });
    }
    setKyeshiResumeOption(false);
  };

  const [ivrRequester, setIvrRequester] = useState<PlayerColor | null>(null);

  const handleIVR = (color: PlayerColor) => {
    if (state[color].ivrQuota > 0) {
      setIvrRequester(color);
      dispatch({ type: 'SET_STATUS', status: 'ivr', ivrRequestedBy: color });
      setIvrDecision(null);
    }
  };

  const handleIVRDecision = (decision: 'accept' | 'reject') => {
    setIvrDecision(decision);
    if (decision === 'accept') {
      sounds.success();
      if (ivrRequester) dispatch({ type: 'IVR_ANIMATE', decision: 'accepted', side: ivrRequester });
    } else {
      sounds.error();
      // Rejected IVR → deduct one video-replay card from the requesting coach + log it.
      if (ivrRequester) dispatch({
        type: 'DECREMENT_IVR',
        player: ivrRequester,
        reason: 'Referee rejected the coach challenge',
      });
    }
    // Broadcast IVR decision to all screens
    (syncChannelRef.current ?? getChannel('match-sync')).send({
      type: 'broadcast',
      event: 'ivr-decision',
      payload: { decision, requester: ivrRequester },
    });
    // Clear animation flag after 3s so it can retrigger next time
    setTimeout(() => dispatch({ type: 'CLEAR_IVR_ANIMATE' }), 3000);
    dispatch({ type: 'SET_STATUS', status: 'paused' });
    setIvrRequester(null);
  };


  const handleKO = (winner: PlayerColor) => {
    const loser: PlayerColor = winner === 'chung' ? 'hong' : 'chung';
    setKoAnimation(true);
    sounds.ko();
    dispatch({ type: 'KO_ANIMATE', side: loser });
    setTimeout(() => {
      dispatch({ type: 'FINISH', winner, method: 'KO' });
      dispatch({ type: 'CLEAR_KO_ANIMATE' });
      setKoAnimation(false);
    }, 3000);
  };

  // Manually fires the golden-point cinematic on the public screen. The
  // button that calls this only shows up once a rest period has ended
  // (awaitingRoundStart), so the referee can announce the sudden-death
  // point right before pressing Start Round.
  const handleGoldenPoint = () => {
    sounds.success();
    dispatch({ type: 'GOLDEN_POINT_ANIMATE' });
    setTimeout(() => dispatch({ type: 'CLEAR_GOLDEN_POINT_ANIMATE' }), 4200);
  };

  const handleAITiebreak = () => {
    const result = analyzeTiebreaker(state, state.currentRound);
    setAiResult(result);
    setRefereeDecisionRound(state.currentRound);
    setShowRefereeDecision(true);
    sounds.success();
  };

  const handleRefereeDecision = (winner: PlayerColor) => {
    dispatch({ type: 'SET_ROUND_WINNER', roundWinner: {
      round: refereeDecisionRound, winner, method: 'ai',
      chungScore: state.chung.scores[refereeDecisionRound - 1]?.total || 0,
      hongScore: state.hong.scores[refereeDecisionRound - 1]?.total || 0,
      tiebreakDetails: aiResult ? {
        reason: aiResult.reason,
        chungStrikeQuality: aiResult.details.chungStrikeQuality,
        hongStrikeQuality: aiResult.details.hongStrikeQuality,
        chungPenalties: aiResult.details.chungPenalties,
        hongPenalties: aiResult.details.hongPenalties,
        chungHighStrikes: aiResult.details.chungHighStrikes,
        hongHighStrikes: aiResult.details.hongHighStrikes,
      } : undefined,
    }});
    setRoundWinner(winner);
    setRoundEndCountdown(5);
    setShowRefereeDecision(false);
    setAiResult(null);
  };

  const handleKomz = (player: PlayerColor, level: 1 | 2) => {
    const opponent: PlayerColor = player === 'chung' ? 'hong' : 'chung';
    dispatch({ type: 'ADD_SCORE', player, scoreType: 'gamjeom' });
    // Binary scheme only: level 2 (Gam-jeom) is worth +2 total, so on top of
    // the +1 already applied by the gamjeom scoreType above, add one more
    // point to the opponent. Single scheme has only one level, always +1.
    if (level === 2 && (state.config.penaltyScheme ?? 'binary') === 'binary') {
      dispatch({ type: 'ADD_SCORE', player: opponent, scoreType: 'punch' });
    }
    sounds.gamjeom();
    setShowKomz(null);
  };

  const handleSkipRest = () => {
    if (state.status === 'rest') dispatch({ type: 'AWAITING_ROUND_START' });
  };

  const handleOpenScoreboard = () => {
    window.open('/scoreboard', 'scoreboard', 'popup=true,width=1920,height=1080');
  };

  // Match selector - load matches from DB
  const handleOpenMatchSelector = async () => {
    const { data } = await supabase.from('tournaments').select('*').order('created_at', { ascending: false });
    setMatchSelectorData(data || []);
    const { data: matches } = await supabase.from('matches').select('*').order('finished_at', { ascending: false }).limit(100);
    setSavedMatchesData(matches || []);
    setShowMatchSelector(true);
  };

  // Cancel the current in-progress match: archive it as 'cancelled' (so it
  // still shows up in — and can be deleted from — the saved matches list),
  // then reset the board.
  const handleCancelMatch = async () => {
    if (!confirm('Cancel this match? It will be saved as Cancelled.')) return;
    saveMatchLocal({
      id: crypto.randomUUID(),
      competition_name: state.competitionName || '',
      match_number: state.matchNumber || 0,
      weight_category: state.weightCategory || null,
      gender: state.gender || null,
      age_group: state.ageGroup || null,
      match_stage: state.matchStage || null,
      chung_name: state.chung.player.name,
      hong_name: state.hong.player.name,
      chung_club: state.chung.player.club || null,
      hong_club: state.hong.player.club || null,
      chung_score: state.chung.totalScore,
      hong_score: state.hong.totalScore,
      status: 'cancelled',
      winner: null,
    });
    await supabase.from('matches').insert({
      competition_name: state.competitionName || '',
      match_number: state.matchNumber || 0,
      mat_number: state.matNumber || null,
      weight_category: state.weightCategory || '',
      gender: state.gender || null,
      age_group: state.ageGroup || null,
      match_stage: state.matchStage || null,
      chung_name: state.chung.player.name,
      hong_name: state.hong.player.name,
      chung_nationality: state.chung.player.nationality,
      hong_nationality: state.hong.player.nationality,
      chung_score: state.chung.totalScore,
      hong_score: state.hong.totalScore,
      chung_gamjeom: state.chung.gamjeomCount,
      hong_gamjeom: state.hong.gamjeomCount,
      winner: null,
      win_method: 'cancelled',
      rounds_data: state.chung.scores.slice(0, state.config.rounds).map((s, i) => ({
        round: i + 1, chung: s.total, hong: state.hong.scores[i]?.total || 0,
      })) as any,
      status: 'cancelled',
      finished_at: new Date().toISOString(),
      config: state.config as any,
    }).then(() => {}, () => { /* already cached locally above */ });
    dispatch({ type: 'RESET' });
    sounds.error();
  };

  // The referee's vote counts as weight 2 (vs. 1 per side judge) — cast it
  // into the exact same weighted tally judges vote into, rather than
  // unilaterally deciding. If this vote alone reaches majority (e.g. no
  // judges connected), it resolves immediately, same as it always did.
  const castRefereeVote = (notif: JudgeNotification, decision: 'approve' | 'reject') => {
    const votes = { ...notif.votes, referee: { decision, weight: 2 } };
    const approveW = Object.values(votes).filter(v => v.decision === 'approve').reduce((s, v) => s + v.weight, 0);
    const rejectW = Object.values(votes).filter(v => v.decision === 'reject').reduce((s, v) => s + v.weight, 0);
    const totalW = 2 + activeJudgeCount;
    const majority = Math.floor(totalW / 2) + 1;
    getChannel('judge-votes').send({
      type: 'broadcast', event: 'score-vote-update',
      payload: { id: notif.id, voterId: 'referee', weight: 2, decision },
    });
    if (approveW >= majority || rejectW >= majority) {
      const approved = approveW >= majority;
      // Same idempotency guard as the channel handlers: a judge vote and
      // the referee's own click can race and both cross the majority
      // threshold for the same notif.id within the same instant.
      if (markVoteProcessed(notif.id)) {
        if (approved && !state.ptgActive) {
          dispatch({ type: 'ADD_SCORE', player: notif.player, scoreType: notif.type, addedBy: 'judge', judgeId: notif.judgeName });
          sounds.success();
        } else {
          sounds.error();
        }
        getChannel('judge-votes').send({
          type: 'broadcast', event: 'score-vote-result',
          payload: { id: notif.id, status: approved ? 'approved' : 'rejected', player: notif.player, type: notif.type, judgeName: notif.judgeName, refereeName },
        });
      }
      setJudgeNotifications(prev => prev.filter(n => n.id !== notif.id));
    } else {
      // Not decisive alone — leave it pending so judges can still weigh in;
      // update our own copy so the badge shows the referee's vote is in.
      setJudgeNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, votes } : n));
    }
  };
  const handleAcceptJudgeScore = (notif: JudgeNotification) => { if (!state.ptgActive) castRefereeVote(notif, 'approve'); };
  const handleRejectJudgeScore = (notif: JudgeNotification) => castRefereeVote(notif, 'reject');

  const isLast10Seconds = state.timeRemaining <= 10 && state.status === 'fighting';
  const chungRoundWins = state.roundWinners.filter(r => r.winner === 'chung').length;
  const hongRoundWins = state.roundWinners.filter(r => r.winner === 'hong').length;

  const handleSwapPlayers = () => {
    // "Reverse Screen" (KPNP PSS) — swaps everything for the two sides:
    // player identity, scores, gamjeom, IVR quota, and the score log —
    // not just the names, so nothing is left mis-attributed mid-match.
    dispatch({ type: 'SWAP_SIDES' });
  };

  const handleExportPDF = () => {
    if (!state.result) return;
    exportMatchPDF({
      competitionName: state.competitionName || 'WAB-TKD',
      matchNumber: state.matchNumber || 0,
      weightCategory: state.weightCategory || '',
      chungName: state.chung.player.name || 'CHUNG',
      hongName: state.hong.player.name || 'HONG',
      chungNationality: state.chung.player.nationality || '',
      hongNationality: state.hong.player.nationality || '',
      chungScore: state.chung.totalScore,
      hongScore: state.hong.totalScore,
      chungGamjeom: state.chung.gamjeomCount,
      hongGamjeom: state.hong.gamjeomCount,
      winner: state.result.winner,
      winMethod: state.result.method,
      rounds: state.chung.scores.slice(0, state.config.rounds).map((s, i) => ({
        round: i + 1, chung: s.total, hong: state.hong.scores[i]?.total || 0,
      })),
    });
  };

  const judgeUrl = `${window.location.origin}/judge?match=${state.id}`;

  // Generate QR when panel opens or match id changes
  useEffect(() => {
    if (!showJudgeLink) return;
    QRCode.toDataURL(judgeUrl, { width: 220, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } })
      .then(setQrDataUrl).catch(() => setQrDataUrl(''));
    // Separate QR for the standalone Android "Side Judge" app — it scans a
    // JSON payload with the Supabase connection info, not a page URL, since
    // it's a different app entirely (not a webpage inside this one).
    const sjUrl = import.meta.env.VITE_SUPABASE_URL;
    const sjKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (sjUrl && sjKey) {
      QRCode.toDataURL(JSON.stringify({ url: sjUrl, key: sjKey }), { width: 220, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } })
        .then(setSideJudgeQrDataUrl).catch(() => setSideJudgeQrDataUrl(''));
    }
  }, [showJudgeLink, judgeUrl]);

  // Local-network pairing QR — lets a judge scan instead of typing the
  // computer's IP/port by hand (which is fiddly and error-prone, especially
  // on a shared hotspot where the address can change between matches).
  useEffect(() => {
    if (!showJudgeLink || !wifiInfo || wifiInfo.ips.length === 0) { setWifiQrDataUrl(''); return; }
    QRCode.toDataURL(JSON.stringify({ mode: 'local', host: wifiInfo.ips[0], port: wifiInfo.port }), { width: 220, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } })
      .then(setWifiQrDataUrl).catch(() => setWifiQrDataUrl(''));
  }, [showJudgeLink, wifiInfo]);

  // Persist referee name
  useEffect(() => { localStorage.setItem('tkd-referee-name', refereeName); }, [refereeName]);

  const handleKeyCapture = (action: string) => {
    setEditingKey(action);
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      // Enter/Return is reserved for the app's opening screen only (skip
      // splash/intro) — it must never be assignable to an in-match action
      // like Start/Pause, or pressing Enter later would unexpectedly
      // start a match and re-trigger the round-start animation.
      if (e.key === 'Enter' || e.key === 'Return') {
        toast.error(lang === 'ar'
          ? 'زر Enter محجوز لبداية التطبيق فقط، لا يمكن استعماله هنا'
          : 'Enter is reserved for app startup and cannot be assigned here');
        setEditingKey(null);
        window.removeEventListener('keydown', handler);
        return;
      }
      const newKey = e.key === ' ' ? ' ' : e.key.toLowerCase();
      setKeyMap(prev => ({ ...prev, [action]: newKey }));
      setEditingKey(null);
      window.removeEventListener('keydown', handler);
    };
    window.addEventListener('keydown', handler);
  };

  const KEY_LABELS: Record<string, string> = {
    'chung_punch': '🔵 Punch', 'chung_trunk_kick': '🔵 Body', 'chung_head_kick': '🔵 Head',
    'chung_turning_kick': '🔵 Turn Body', 'chung_turning_head': '🔵 Turn Head', 'chung_gamjeom': '🔵 Gamjeom', 'chung_undo': '🔵 Undo',
    'hong_punch': '🔴 Punch', 'hong_trunk_kick': '🔴 Body', 'hong_head_kick': '🔴 Head',
    'hong_turning_kick': '🔴 Turn Body', 'hong_turning_head': '🔴 Turn Head', 'hong_gamjeom': '🔴 Gamjeom', 'hong_undo': '🔴 Undo',
    'start_pause': '⏯ Start/Pause', 'kyeshi': '⚠ Kyeshi', 'doctor': '🏥 Doctor',
    'ivr_chung': '📹 IVR Blue', 'ivr_hong': '📹 IVR Red', 'reset': '🔄 Reset',
  };

  const displayKey = (key: string) => {
    if (key === ' ') return 'SPACE';
    if (key === 'escape') return 'ESC';
    return key.toUpperCase();
  };

  return (
    <div className="min-h-screen gradient-dark flex flex-col">
      
      <TournamentBar onSelectFinishedMatch={(matchNumber) => { setResultViewFocusMatch(matchNumber); setShowResultView(true); }} />
      <div className="p-3 flex flex-col gap-3 flex-1">

        {/* Header */}
        <div className="panel p-3 flex items-center justify-between">
          <div>
            <h1 className="title-power text-sm">{t('operator')}</h1>
            <p className="text-xs text-[hsl(var(--muted-foreground))]">{state.competitionName || 'WAB-TKD'}</p>
          </div>
          <div className="text-center">
            <div className={`text-xs font-bold uppercase ${
              state.status === 'fighting' ? 'text-[hsl(var(--success))]' :
              state.status === 'paused' ? 'text-[hsl(var(--warning))]' :
              state.status === 'doctor' || state.status === 'kyeshi' ? 'text-[hsl(var(--destructive))]' :
              state.status === 'finished' ? 'text-[hsl(var(--gold))]' : 'text-[hsl(var(--muted-foreground))]'
            }`}>
              {state.status === 'fighting' ? t('fighting') : state.status === 'ivr' ? t('ivr') : 
               state.status === 'rest' ? t('rest') : state.status === 'paused' ? (state.awaitingRoundStart ? t('callPlayers') : t('paused')) :
               state.status === 'doctor' ? t('doctor') : state.status === 'kyeshi' ? t('kyeshi') : t(state.status as any)}
            </div>
            <div className="text-xs text-[hsl(var(--muted-foreground))]">{t('match')} {state.matchNumber || '---'} • {state.weightCategory || '---'}</div>
            <div className="text-[10px] text-[hsl(var(--muted-foreground))] flex items-center justify-center gap-1 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${activeJudgeCount > 0 ? 'bg-[hsl(var(--success))]' : 'bg-[hsl(var(--muted-foreground))]/40'}`} />
              {activeJudgeCount} {activeJudgeCount === 1 ? 'Judge' : 'Judges'} Connected
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (state.callScreenActive) {
                  dispatch({ type: 'SET_CALL_SCREEN', active: false });
                  dispatch({ type: 'SET_CALL_CONTROL_WAITING' });
                  return;
                }
                // Opening the call surface must also start the real broadcast
                // sequence. Previously this button only changed the waiting
                // screen flag, so the referee saw the button but no animation.
                dispatch({ type: 'SET_CALL_SCREEN', active: true });
                window.setTimeout(() => dispatch({ type: 'START_AUTO_CALL_SEQUENCE' }), 0);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black transition-all ${
                state.callScreenActive
                  ? 'bg-[#f2c14e] text-black shadow-[0_0_18px_rgba(242,193,78,.28)] hover:brightness-110'
                  : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              }`}
              title={state.callScreenActive ? 'إلغاء الاستدعاء — العودة إلى شاشة المباراة' : 'بدء استدعاء الأزرق أولاً ثم الأحمر'}
            >
              <Bell size={13} />
              {state.callScreenActive ? 'إلغاء الاستدعاء' : 'استدعاء اللاعبين'}
            </button>
            <button onClick={handleOpenMatchSelector}
              className="p-1.5 rounded-lg bg-[hsl(var(--gold))]/20 text-[hsl(var(--gold))] hover:bg-[hsl(var(--gold))]/30 transition-colors" title={t('selectMatchTitle')}>
              <Search size={14} />
            </button>
            <button onClick={() => setShowResultView(true)}
              className="p-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors" title={t('resultLabel')}>
              <ClipboardList size={14} />
            </button>
            <button onClick={handleOpenScoreboard}
              className="p-1.5 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/30 transition-colors" title={t('openScoreboardTitle')}>
              <Monitor size={14} />
            </button>
            <button onClick={() => setShowMiniPreview(s => !s)}
              className={`p-1.5 rounded-lg transition-colors ${
                showMiniPreview
                  ? 'bg-[hsl(var(--info))]/30 text-[hsl(var(--info))]'
                  : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              }`} title={t('livePreviewTitle')}>
              {showMiniPreview ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button onClick={() => { setShowKeyboardMap(!showKeyboardMap); setShowKeyConfig(false); }}
              className="p-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors" title={t('keyboardShortcutsTitle')}>
              <Keyboard size={14} />
            </button>
            <button onClick={() => soundSettings.toggleMuted()}
              className={`p-1.5 rounded-lg transition-colors ${
                isMuted
                  ? 'bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))]'
                  : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              }`} title={isMuted ? t('unmuteSounds') : t('muteSounds')}>
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button onClick={() => setShowJudgeLink(!showJudgeLink)}
              className="p-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors" title={t('judgeLinkQrTitle')}>
              <QrCode size={14} />
            </button>
            <button onClick={handleSwapPlayers}
              className="p-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors" title={t('swapPlayers')}>
              <ArrowLeftRight size={14} />
            </button>
            <button onClick={() => dispatch({ type: state.testMode ? 'EXIT_TEST_MODE' : 'ENTER_TEST_MODE' })}
              className={`p-1.5 rounded-lg transition-colors ${
                state.testMode
                  ? 'bg-[hsl(var(--warning))]/30 text-[hsl(var(--warning))]'
                  : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              }`} title={state.testMode ? t('exitTestMode') : t('enterTestMode')}>
              <FlaskConical size={14} />
            </button>
            <div className="text-right">
              <div className="text-xs text-[hsl(var(--muted-foreground))]">{t('round')}</div>
              <div className="font-display font-bold text-[hsl(var(--primary))] text-lg">{state.currentRound}/{state.config.rounds}</div>
              <div className="mt-0.5 text-[10px] font-mono text-[hsl(var(--gold))]/90" title={t('activePointGapTitle')}>
                PTG: {state.config.pointGap}
              </div>
            </div>
          </div>
        </div>

        {/* Match strip — right below the header, right above the timer, so
            the referee always sees they're mid-tournament and how many
            matches have passed without leaving this screen. */}
        {refBracket && (
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0"><MatchStrip matches={refBracket} currentMatchId={state.bracketMatchId} /></div>
            {/* League standings toggle — only meaningful for round-robin
                tournaments (state.leagueStandings is only populated for
                those). Shows a live points/wins table on the audience
                screen, e.g. between matches, without leaving Operator. */}
            {state.leagueStandings && state.leagueStandings.length > 0 && (
              <button onClick={() => dispatch({ type: 'SET_SHOW_STANDINGS', show: !state.showStandings })}
                title="عرض/إخفاء ترتيب الدوري فشاشة الجمهور"
                className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition ${
                  state.showStandings ? 'bg-[hsl(var(--gold))]/20 border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'bg-secondary border-border text-muted-foreground hover:text-foreground'
                }`}>
                <ListOrdered size={14} /> {state.showStandings ? 'إخفاء الترتيب' : 'الترتيب'}
              </button>
            )}
          </div>
        )}

        {/* Test Mode — equipment/software test; scoring here never touches the real record */}
        {state.testMode && (
          <div className="panel p-3 border-2 border-[hsl(var(--warning))] bg-[hsl(var(--warning))]/10 animate-fade-in flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-black text-[hsl(var(--warning))] font-display font-black text-sm tracking-widest animate-pulse border-2 border-[hsl(var(--warning))]">
              <FlaskConical size={14} className="inline -mt-0.5 me-1" /> {t('testMode')}
            </div>
            <div className="text-xs text-[hsl(var(--muted-foreground))]">{t('testModeHint')}</div>
          </div>
        )}

        {/* PTG Active — referee confirmation banner (round ends only after confirm) */}
        {state.ptgActive && state.ptgWinner && (
          <div className="panel p-4 border-2 border-[hsl(var(--gold))] bg-[hsl(var(--gold))]/10 animate-fade-in">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="px-3 py-1.5 rounded-lg bg-black text-[hsl(var(--gold))] font-display font-black text-xl tracking-widest animate-pulse border-2 border-[hsl(var(--gold))]">
                  PTG
                </div>
                <div>
                  <div className="font-display font-black text-sm text-[hsl(var(--gold))]">
                    POINT GAP — Round {state.currentRound} frozen
                  </div>
                  <div className="text-xs text-[hsl(var(--muted-foreground))]">
                    Rule: gap ≥ {state.ptgValueAtTrigger ?? state.config.pointGap} pts •{' '}
                    Winner:{' '}
                    <span className={state.ptgWinner === 'chung' ? 'text-[hsl(var(--chung))] font-bold' : 'text-[hsl(var(--hong))] font-bold'}>
                      {state.ptgWinner === 'chung'
                        ? (state.chung.player.name || 'CHUNG')
                        : (state.hong.player.name || 'HONG')}
                    </span>
                  </div>
                  <div className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">
                    Timer is paused. Confirm to record the round winner and start rest.
                  </div>
                </div>
              </div>
              <button
                onClick={() => { sounds.success(); dispatch({ type: 'CONFIRM_PTG' }); }}
                className="px-4 py-2 rounded-lg bg-[hsl(var(--gold))] text-black font-display font-black text-sm flex items-center gap-2 active:scale-95">
                <Check size={16} /> CONFIRM PTG &amp; END ROUND
              </button>
            </div>
          </div>
        )}

        {/* Tie-round referee decision — block flow until winner is picked */}
        {state.pendingRoundDecision && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.85)' }}>
            <div className="panel p-6 max-w-lg w-full mx-4 border-2 border-[hsl(var(--gold))]/60">
              <div className="text-center mb-4">
                <div className="font-display text-xl font-black text-[hsl(var(--gold))] tracking-widest">ROUND {state.currentRound} — TIE</div>
                <div className="text-sm text-[hsl(var(--muted-foreground))] mt-1">
                  Referee must decide the round winner before rest begins.
                </div>
                <div className="mt-3 font-display text-2xl">
                  <span className="text-[hsl(var(--chung))] font-bold">{state.chung.scores[state.currentRound - 1]?.total ?? 0}</span>
                  <span className="text-white/30 mx-3">—</span>
                  <span className="text-[hsl(var(--hong))] font-bold">{state.hong.scores[state.currentRound - 1]?.total ?? 0}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => dispatch({ type: 'RESOLVE_DRAW_ROUND', winner: 'hong' })}
                  className="btn-hong rounded-xl py-4 font-display font-black text-lg flex flex-col items-center">
                  <FlagImage code={state.hong.player.nationality} size={48} className="h-8 w-11 rounded mb-1" />
                  {state.hong.player.name || 'HONG'} WINS
                </button>
                <button onClick={() => dispatch({ type: 'RESOLVE_DRAW_ROUND', winner: 'chung' })}
                  className="btn-chung rounded-xl py-4 font-display font-black text-lg flex flex-col items-center">
                  <FlagImage code={state.chung.player.nationality} size={48} className="h-8 w-11 rounded mb-1" />
                  {state.chung.player.name || 'CHUNG'} WINS
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Substitute Player (Par Équipe) — REQUEST_SUBSTITUTION already
            flips status to 'paused' the instant it's dispatched (whether
            requested between rounds or mid-fight), so pendingSubstitution
            is never seen alongside status 'fighting' — the confirm dialog
            below always has the clock already stopped. */}
        {state.pendingSubstitution && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.9)' }}>
            <div className="panel p-6 max-w-md w-full mx-4 border-2 border-[hsl(var(--warning))]/60">
              <div className="text-center mb-4">
                <div className="font-display text-2xl font-black text-[hsl(var(--warning))] tracking-widest">{t('substitutionLabel')}</div>
                <div className={`font-display text-lg font-bold mt-1 ${state.pendingSubstitution.side === 'chung' ? 'text-[hsl(var(--chung))]' : 'text-[hsl(var(--hong))]'}`}>
                  {state.pendingSubstitution.side === 'chung' ? 'BLUE / أزرق' : 'RED / أحمر'}
                </div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] mt-2">اختر من قائمة الفريق أو أدخل اسماً يدوياً</div>
              </div>
              {(state.teamRoster?.[state.pendingSubstitution.side]?.length ?? 0) > 0 && (
                <div className="space-y-1 mb-3 max-h-40 overflow-y-auto">
                  {state.teamRoster![state.pendingSubstitution.side].map((p, i) => (
                    <button key={i}
                      onClick={() => {
                        const side = state.pendingSubstitution!.side;
                        dispatch({ type: 'CONFIRM_SUBSTITUTION', side, name: p.name, photo: p.photo, nationality: p.nationality, playerNumber: p.playerNumber, seedNumber: p.seedNumber });
                        setSubInputName('');
                      }}
                      disabled={p.name === state[state.pendingSubstitution!.side].player.name}
                      className="w-full text-start px-3 py-2 rounded-lg bg-[hsl(var(--secondary))]/50 hover:bg-[hsl(var(--secondary))] disabled:opacity-30 text-sm text-[hsl(var(--foreground))]">
                      {p.name} {p.nationality && <span className="text-[hsl(var(--muted-foreground))] text-xs">({p.nationality})</span>}
                    </button>
                  ))}
                </div>
              )}
              <input
                autoFocus
                value={subInputName}
                onChange={e => setSubInputName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && subInputName.trim() && state.pendingSubstitution) {
                    const side = state.pendingSubstitution.side;
                    dispatch({ type: 'CONFIRM_SUBSTITUTION', side, name: subInputName.trim() });
                    setSubInputName('');
                  }
                }}
                placeholder="اسم اللاعب"
                className="w-full text-center bg-[hsl(var(--secondary))]/50 border border-border rounded-lg px-3 py-3 text-lg font-semibold mb-3"
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => { dispatch({ type: 'CANCEL_SUBSTITUTION' }); setSubInputName(''); }}
                  className="rounded-xl py-3 font-display font-bold bg-[hsl(var(--secondary))] text-[hsl(var(--foreground))]"
                >
                  إلغاء
                </button>
                <button
                  disabled={!subInputName.trim()}
                  onClick={() => {
                    if (!state.pendingSubstitution) return;
                    const side = state.pendingSubstitution.side;
                    dispatch({ type: 'CONFIRM_SUBSTITUTION', side, name: subInputName.trim() });
                    setSubInputName('');
                  }}
                  className="rounded-xl py-3 font-display font-bold bg-[hsl(var(--warning))] text-black disabled:opacity-40"
                >
                  تأكيد التبديل
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Judge Score Notifications */}
        {judgeNotifications.length > 0 && (
          <div className="space-y-2">
            {judgeNotifications.map(notif => (
              <div key={notif.id} className="panel p-3 border-2 border-[hsl(var(--gold))]/50 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[hsl(var(--gold))] font-display text-xs font-bold">📋 Judge Request</span>
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">{notif.judgeName}</span>
                    <span className="text-[10px] text-[hsl(var(--muted-foreground))]">
                      {Object.values(notif.votes).reduce((s, v) => s + v.weight, 0)}/{2 + activeJudgeCount} weight
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className={notif.player === 'chung' ? 'text-[hsl(var(--chung))]' : 'text-[hsl(var(--hong))]'}>
                      {SCORE_ICONS[notif.type]} {SCORE_LABELS[notif.type]} → {notif.player.toUpperCase()}
                    </span>
                    <button onClick={() => handleAcceptJudgeScore(notif)}
                      className="p-1.5 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] active:scale-95">
                      <Check size={16} />
                    </button>
                    <button onClick={() => handleRejectJudgeScore(notif)}
                      className="p-1.5 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] active:scale-95">
                      <X size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Match Selector Modal — with delete + quick-create form */}
        {showMatchSelector && (
          <div className="panel p-4 border-2 border-[hsl(var(--primary))]/30 animate-fade-in space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[hsl(var(--primary))]">🔍 Quick Match / Saved Tournaments</h3>
              <button onClick={() => setShowMatchSelector(false)} className="text-xs text-[hsl(var(--muted-foreground))]">✕</button>
            </div>

            {/* Quick match form */}
            <div className="rounded-lg p-3 bg-[hsl(var(--secondary))]/30 border border-[hsl(var(--gold))]/30">
              <div className="font-display text-[11px] font-bold text-[hsl(var(--gold))] mb-2 tracking-wider">⚡ QUICK MATCH</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder={t('tournamentNamePlaceholder')}
                  defaultValue={state.competitionName || ''}
                  className="col-span-2 px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onBlur={e => dispatch({ type: 'SET_MATCH_INFO', competitionName: e.target.value })}
                />
                <input
                  placeholder={t('weightPlaceholder')}
                  defaultValue={state.weightCategory || ''}
                  className="px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onBlur={e => dispatch({ type: 'SET_MATCH_INFO', weightCategory: e.target.value })}
                />
                <input
                  placeholder={t('categoryPlaceholder')}
                  defaultValue={state.ageGroup || ''}
                  className="px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onBlur={e => dispatch({ type: 'SET_MATCH_INFO', ageGroup: e.target.value })}
                />
                <select
                  defaultValue={state.gender || 'male'}
                  className="px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onChange={e => dispatch({ type: 'SET_MATCH_INFO', gender: e.target.value as 'male' | 'female' })}
                >
                  <option value="male">{t('menLabel')}</option>
                  <option value="female">{t('womenLabel')}</option>
                </select>
                <input
                  type="number"
                  placeholder={t('matchNumberPlaceholder')}
                  defaultValue={state.matchNumber || ''}
                  className="px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onBlur={e => dispatch({ type: 'SET_MATCH_INFO', matchNumber: parseInt(e.target.value) || 0 })}
                />
                <select
                  defaultValue={state.matchStage || ''}
                  className="col-span-2 px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))]"
                  onChange={e => dispatch({ type: 'SET_MATCH_INFO', matchStage: (e.target.value || undefined) as MatchStage | undefined })}
                  title={t('matchStage')}
                >
                  <option value="">{t('matchStage')}…</option>
                  {(Object.keys(MATCH_STAGE_LABELS) as MatchStage[]).map(stage => (
                    <option key={stage} value={stage}>{MATCH_STAGE_LABELS[stage][lang === 'ar' ? 'ar' : 'en']}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder={t('matNumberPlaceholder')}
                  value={state.matNumber || ''}
                  readOnly={!!getAssignedMatNumber()}
                  className="px-2 py-1.5 rounded bg-[hsl(var(--background))] text-xs border border-[hsl(var(--border))] read-only:opacity-60"
                  onChange={e => { if (!getAssignedMatNumber()) dispatch({ type: 'SET_MATCH_INFO', matNumber: parseInt(e.target.value) || undefined }); }}
                  title={getAssignedMatNumber() ? 'Assigned to this computer in Admin' : t('matNumber')}
                />
              </div>
              <button
                onClick={() => { dispatch({ type: 'RESET' }); setShowMatchSelector(false); sounds.success(); }}
                className="w-full mt-2 px-3 py-1.5 rounded bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] font-bold text-xs">
                ✓ Apply &amp; Reset Match
              </button>
            </div>

            {/* Saved tournaments */}
            <div>
              <div className="font-display text-[11px] font-bold text-[hsl(var(--muted-foreground))] mb-2 tracking-wider">📚 SAVED TOURNAMENTS</div>
              {matchSelectorData.length === 0 ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))] text-center py-3">{t('noTournamentsYet')}</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {matchSelectorData.map(tn => (
                    <div key={tn.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[hsl(var(--secondary))]/50">
                      <button onClick={() => {
                        dispatch({ type: 'SET_MATCH_INFO', competitionName: tn.name, weightCategory: tn.weight_category });
                        setShowMatchSelector(false);
                      }}
                        className="flex-1 text-left text-sm hover:text-[hsl(var(--primary))] transition-colors">
                        <div className="font-semibold text-[hsl(var(--foreground))]">{tn.name}</div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))]">{tn.gender === 'male' ? 'M' : 'F'} • {tn.weight_category} • {tn.format}</div>
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm(`Delete tournament "${tn.name}"?`)) return;
                          await supabase.from('tournaments').delete().eq('id', tn.id);
                          setMatchSelectorData(prev => prev.filter(x => x.id !== tn.id));
                          sounds.error();
                        }}
                        className="p-1.5 rounded bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive))]/30"
                        title={t('deleteTournamentTitle')}>
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Matches — archive of finished AND cancelled matches, all types */}
            <div className="mt-4">
              <div className="font-display text-[11px] font-bold text-[hsl(var(--muted-foreground))] mb-2 tracking-wider">📋 SAVED MATCHES</div>
              {savedMatchesData.length === 0 ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))] text-center py-3">{t('noSavedMatchesYet')}</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {savedMatchesData.map(m => (
                    <div key={m.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[hsl(var(--secondary))]/50">
                      <div className="flex-1 text-left text-sm min-w-0">
                        <div className="font-semibold text-[hsl(var(--foreground))] truncate flex items-center gap-1.5">
                          {m.status === 'cancelled' ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))]">{t('cancelledLabel')}</span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[hsl(var(--success))]/20 text-[hsl(var(--success))]">{t('finished')}</span>
                          )}
                          {m.chung_name || '—'} vs {m.hong_name || '—'}
                        </div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))] truncate">
                          {m.competition_name} • #{m.match_number} • {m.weight_category}
                          {m.status !== 'cancelled' && <> • {m.chung_score}-{m.hong_score} • {m.winner === 'chung' ? m.chung_name : m.hong_name} won ({m.win_method})</>}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          if (!confirm('Delete this saved match permanently?')) return;
                          await supabase.from('matches').delete().eq('id', m.id);
                          setSavedMatchesData(prev => prev.filter(x => x.id !== m.id));
                          sounds.error();
                        }}
                        className="p-1.5 rounded bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive))]/30 shrink-0"
                        title={t('deleteMatchTitle')}>
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}


        {/* Keyboard shortcuts panel */}
        {showKeyboardMap && (
          <div className="panel p-3 animate-fade-in">
            <div className="flex items-center gap-2 mb-2">
              <Keyboard size={14} className="text-[hsl(var(--primary))]" />
              <span className="font-display text-xs text-[hsl(var(--primary))] font-bold">{t('keyboardShortcutsTitle')}</span>
              <button onClick={() => setShowKeyConfig(true)} className="ms-auto text-xs px-2 py-1 rounded bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] font-semibold flex items-center gap-1">
                <Settings2 size={10} /> Customize
              </button>
              <button onClick={() => setShowKeyboardMap(false)} className="text-xs text-[hsl(var(--muted-foreground))]">✕</button>
            </div>
            {!showKeyConfig ? (
              <div className="grid grid-cols-3 gap-2 text-[10px]">
                <div className="space-y-1">
                  <div className="font-bold text-[hsl(var(--chung))]">{t('chungBlueLabel')}</div>
                  {['chung_punch', 'chung_trunk_kick', 'chung_head_kick', 'chung_turning_kick', 'chung_turning_head', 'chung_gamjeom', 'chung_undo'].map(k => (
                    <div key={k}><kbd className="px-1 rounded bg-[hsl(var(--secondary))]">{displayKey(keyMap[k])}</kbd> {KEY_LABELS[k]?.replace('🔵 ', '')}</div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-[hsl(var(--hong))]">{t('hongRedLabel')}</div>
                  {['hong_punch', 'hong_trunk_kick', 'hong_head_kick', 'hong_turning_kick', 'hong_turning_head', 'hong_gamjeom', 'hong_undo'].map(k => (
                    <div key={k}><kbd className="px-1 rounded bg-[hsl(var(--secondary))]">{displayKey(keyMap[k])}</kbd> {KEY_LABELS[k]?.replace('🔴 ', '')}</div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-[hsl(var(--gold))]">{t('controlsLabel')}</div>
                  {['start_pause', 'kyeshi', 'doctor', 'ivr_chung', 'ivr_hong', 'reset'].map(k => (
                    <div key={k}><kbd className="px-1 rounded bg-[hsl(var(--secondary))]">{displayKey(keyMap[k])}</kbd> {KEY_LABELS[k]?.replace(/^[^ ]+ /, '')}</div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1 max-h-64 overflow-y-auto">
                <p className="text-[10px] text-[hsl(var(--muted-foreground))] mb-2">{t('clickKeyToReassign')}</p>
                {Object.entries(KEY_LABELS).map(([action, label]) => (
                  <div key={action} className="flex items-center justify-between text-xs py-1">
                    <span className="text-[hsl(var(--foreground))]">{label}</span>
                    <button onClick={() => handleKeyCapture(action)}
                      className={`px-3 py-1 rounded font-mono text-sm min-w-[60px] text-center transition-all ${
                        editingKey === action 
                          ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] animate-pulse' 
                          : 'bg-[hsl(var(--secondary))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--primary))]/20'
                      }`}>
                      {editingKey === action ? '...' : displayKey(keyMap[action] || '')}
                    </button>
                  </div>
                ))}
                <div className="flex gap-2 mt-2">
                  <button onClick={() => setKeyMap({ ...DEFAULT_KEY_MAP })} className="text-xs px-3 py-1 rounded bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))]">{t('resetDefaultsLabel')}</button>
                  <button onClick={() => setShowKeyConfig(false)} className="text-xs px-3 py-1 rounded bg-[hsl(var(--success))]/20 text-[hsl(var(--success))]">{t('doneLabel')}</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Judge Link Panel + QR + Referee name */}
        {showJudgeLink && (
          <div className="panel p-3 animate-fade-in space-y-3">
            <div className="flex items-center gap-2">
              <Link2 size={14} className="text-[hsl(var(--primary))]" />
              <span className="font-display text-xs text-[hsl(var(--primary))] font-bold">{t('judgeConnection')}</span>
            </div>

            <div className="flex flex-col md:flex-row gap-3 items-start">
              {qrDataUrl && (
                <div className="p-2 rounded-lg bg-white flex-shrink-0">
                  <img src={qrDataUrl} alt={t('judgeMatchQrAlt')} className="w-[180px] h-[180px] block" />
                </div>
              )}
              <div className="flex-1 w-full space-y-2">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))]">{t('matchLinkLabel')}</label>
                  <div className="flex items-center gap-2 mt-1">
                    <input readOnly value={judgeUrl} className="flex-1 px-3 py-1.5 rounded bg-[hsl(var(--secondary))] text-[hsl(var(--foreground))] text-xs border border-[hsl(var(--border))]" />
                    <button onClick={() => { navigator.clipboard.writeText(judgeUrl); sounds.click(); }}
                      className="px-3 py-1.5 rounded bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] text-xs font-semibold">
                      {t('copy')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))]">{t('mainRefereeNameLabel')}</label>
                  <input value={refereeName} onChange={e => setRefereeName(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded bg-[hsl(var(--secondary))] text-[hsl(var(--foreground))] text-xs border border-[hsl(var(--border))]" />
                </div>

                <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                  Judges scan the QR (or open the link) to connect to this exact match. Approve/reject decisions are broadcast with your name.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Side Judge Android app — separate standalone app, connects via
            Supabase directly rather than opening a page inside this app. */}
        {showJudgeLink && (
          <div className="panel p-3 animate-fade-in space-y-3">
            <div className="flex items-center gap-2">
              <QrCode size={14} className="text-[hsl(var(--gold))]" />
              <span className="font-display text-xs text-[hsl(var(--gold))] font-bold">{t('sideJudgeAppConnectionLabel')}</span>
            </div>
            {sideJudgeQrDataUrl ? (
              <div className="flex flex-col md:flex-row gap-3 items-start">
                <div className="p-2 rounded-lg bg-white flex-shrink-0">
                  <img src={sideJudgeQrDataUrl} alt={t('sideJudgeQrAlt')} className="w-[180px] h-[180px] block" />
                </div>
                <div className="flex-1 w-full space-y-2">
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                    {t('sideJudgeAppInstructions')}
                  </p>
                  <button onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify({ url: import.meta.env.VITE_SUPABASE_URL, key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY }));
                      sounds.click();
                    }}
                    className="px-3 py-1.5 rounded bg-[hsl(var(--gold))]/20 text-[hsl(var(--gold))] text-xs font-semibold">
                    {t('copyConnectionJsonLabel')}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                Cloud sync isn't configured (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY missing), so there's no
                connection info to encode yet.
              </p>
            )}
          </div>
        )}

        {/* Which transport judge phones connect through. This governs the
            Wi-Fi panel below — Internet mode instead relies on the
            separate in-browser /judge page and Supabase Realtime. */}
        {showJudgeLink && (
          <div className="panel p-3 animate-fade-in space-y-2">
            <span className="font-display text-xs text-[hsl(var(--muted-foreground))] font-bold uppercase tracking-wide">{t('judgeConnectionModeLabel')}</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button onClick={() => handleSetConnMode('internet')}
                className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[10px] font-semibold ${connMode === 'internet' ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]' : 'border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'}`}>
                <Link2 size={13} /> Internet
              </button>
              <button onClick={() => handleSetConnMode('wifi')}
                className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[10px] font-semibold ${connMode === 'wifi' ? 'border-[hsl(var(--success))] bg-[hsl(var(--success))]/10 text-[hsl(var(--success))]' : 'border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'}`}>
                <Wifi size={13} /> Local Wi-Fi
              </button>
            </div>
            <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
              {connMode === 'internet' ? 'Both this computer and every judge phone need internet access.'
                : 'No internet needed — just the same Wi-Fi network or a hotspot from this computer.'}
            </p>
          </div>
        )}

        {/* Whether a side judge's submitted score needs the referee's
            (weighted majority) approval before it counts, or is applied
            the instant the judge presses it. Live-toggleable — doesn't
            reset or pause the match. */}
        {showJudgeLink && (
          <div className="panel p-3 animate-fade-in space-y-2">
            <span className="font-display text-xs text-[hsl(var(--muted-foreground))] font-bold uppercase tracking-wide">{t('sideJudgeScoresLabel')}</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => dispatch({ type: 'UPDATE_CONFIG', config: { autoApproveJudgeScores: false } })}
                className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[10px] font-semibold ${!state.config.autoApproveJudgeScores ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]' : 'border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'}`}>
                <Shield size={13} /> Require Approval
              </button>
              <button
                onClick={() => dispatch({ type: 'UPDATE_CONFIG', config: { autoApproveJudgeScores: true } })}
                className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[10px] font-semibold ${state.config.autoApproveJudgeScores ? 'border-[hsl(var(--success))] bg-[hsl(var(--success))]/10 text-[hsl(var(--success))]' : 'border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'}`}>
                <FastForward size={13} /> Auto-Approve
              </button>
            </div>
            <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
              {state.config.autoApproveJudgeScores
                ? 'A judge\'s score is added to the scoreboard the instant they submit it — no vote, no notification.'
                : 'A judge\'s score needs the weighted majority (referee + connected judges) to approve it, same as today.'}
            </p>
          </div>
        )}

        {/* Local Network (Wi-Fi) judge connections — offline, no internet.
            Judges just type this computer's address into their phone, or
            scan the QR code below. */}
        {showJudgeLink && connMode === 'wifi' && (
          <div className="panel p-3 animate-fade-in space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Wifi size={14} className="text-[hsl(var(--success))]" />
              <span className="font-display text-xs text-[hsl(var(--success))] font-bold">{t('localNetworkJudgeConnLabel')}</span>
              {wifiStatus && (
                <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  wifiStatus.state === 'listening' ? 'bg-[hsl(var(--success))]/15 text-[hsl(var(--success))]'
                  : wifiStatus.state === 'error' ? 'bg-red-500/15 text-red-400' : 'bg-amber-500/15 text-amber-400'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    wifiStatus.state === 'listening' ? 'bg-[hsl(var(--success))]' : wifiStatus.state === 'error' ? 'bg-red-400' : 'bg-amber-400 animate-pulse'
                  }`} />
                  {wifiStatus.state === 'listening' ? 'Server ready' : wifiStatus.state === 'error' ? 'Server error — retrying' : 'Starting…'}
                </span>
              )}
              {wifiStatus?.state === 'error' && (
                <button
                  onClick={async () => {
                    setWifiRestarting(true);
                    sounds.click();
                    await localWifi.restartServer();
                    setWifiInfo(await localWifi.getServerInfo());
                    setWifiRestarting(false);
                  }}
                  disabled={wifiRestarting}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 text-[10px] font-semibold hover:bg-red-500/25 disabled:opacity-50"
                >
                  <FastForward size={10} /> {wifiRestarting ? 'Restarting…' : 'Restart connection'}
                </button>
              )}
            </div>
            {wifiStatus?.state === 'error' && wifiStatus.error && (
              <p className="text-[10px] text-red-400">{wifiStatus.error}</p>
            )}
            {!wifiInfo || wifiInfo.ips.length === 0 ? (
              <div className="space-y-2">
                <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                  No Wi-Fi network detected on this computer yet. This computer isn't an access point by itself — it needs to
                  either join the venue's Wi-Fi, or turn ON its own mobile hotspot (its Wi-Fi radio then broadcasts a network
                  judge phones can join directly, with zero internet). Judge phones never need internet either way — only a
                  network in common with this computer.
                </p>
                <div className="flex gap-2">
                  {(window as any).electronAPI && (
                    <button onClick={async () => { await localWifi.openHotspotSettings(); sounds.click(); }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] text-xs font-semibold">
                      <Wifi size={12} /> Open Hotspot Settings
                    </button>
                  )}
                  <button onClick={async () => { setWifiInfo(await localWifi.getServerInfo()); sounds.click(); }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] text-xs font-semibold">
                    <FastForward size={12} /> Re-check
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                  On each judge's phone: open the Side Judge app, choose "Local Network", then either scan the QR code
                  below or type in the address manually and tap Connect.
                </p>
                <div className="flex flex-col md:flex-row gap-3 items-start">
                  {wifiQrDataUrl && (
                    <div className="p-2 rounded-lg bg-white flex-shrink-0">
                      <img src={wifiQrDataUrl} alt={t('localNetworkPairingQrAlt')} className="w-[140px] h-[140px] block" />
                    </div>
                  )}
                  <div className="flex-1 w-full space-y-1">
                    {wifiInfo.ips.map(ip => (
                      <div key={ip} className="px-3 py-2 rounded bg-[hsl(var(--secondary))] text-center">
                        <span className="font-mono text-sm font-bold text-[hsl(var(--success))]">{ip}:{wifiInfo.port}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {wifiInfo.ips.length > 1 && (
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                    Multiple network adapters detected — the QR/first address is used; if it doesn't connect, try another one from the list manually.
                  </p>
                )}
                <p className="text-[10px] text-[hsl(var(--muted-foreground))]">
                  This address updates automatically if the network changes (new Wi-Fi, new DHCP lease, hotspot toggled) — no need to refresh manually.
                </p>
                {wifiJudges.length > 0 && (
                  <div className="space-y-1.5">
                    {wifiJudges.map(j => (
                      <div key={j.id} className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[hsl(var(--success))]/10 border border-[hsl(var(--success))]/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-[hsl(var(--success))]" />
                        <span className="text-xs text-[hsl(var(--success))] font-semibold">{j.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Timer + Controls */}
        <div className="panel p-4 flex flex-col items-center">
          {state.isGoldenRound && state.status !== 'rest' && (
            <div className="flex items-center gap-1.5 mb-2 px-4 py-1.5 rounded-full bg-[hsl(var(--gold))]/20 border-2 border-[hsl(var(--gold))] animate-pulse">
              <Trophy size={14} className="text-[hsl(var(--gold))]" />
              <span className="font-display font-black text-sm text-[hsl(var(--gold))] tracking-widest uppercase">
                Golden Point — First Score Wins
              </span>
            </div>
          )}
          <div className={`timer-display text-5xl ${
            state.timeRemaining <= 10 && state.status === 'fighting' ? 'text-[hsl(var(--destructive))] animate-pulse' :
            state.status === 'rest' ? 'text-[hsl(var(--info))]' : 'text-[hsl(var(--foreground))]'
          }`}>{formatTime(state.timeRemaining)}</div>

          {state.status === 'paused' && state.awaitingRoundStart && (
            <button onClick={handleGoldenPoint}
              className="flex items-center gap-1.5 mt-2 px-4 py-1.5 rounded-full bg-[hsl(var(--gold))]/20 border-2 border-[hsl(var(--gold))] text-[hsl(var(--gold))] font-display font-black text-sm tracking-widest hover:bg-[hsl(var(--gold))]/30 transition-colors">
              <Trophy size={14} /> {t('goldenPointButton')}
            </button>
          )}

          {/* Manual escape hatch for the golden-point cinematic on the public
              screen — visible any time it's currently playing (automatic
              "round starts" trigger or the manual button above), so the
              referee can dismiss it immediately instead of waiting out the
              full ~4s, or if it ever needs to be cut short. */}
          {!!state.goldenPointAnimation && (
            <button onClick={() => dispatch({ type: 'CLEAR_GOLDEN_POINT_ANIMATE' })}
              className="flex items-center gap-1.5 mt-2 px-4 py-1.5 rounded-full bg-[hsl(var(--muted))] border-2 border-[hsl(var(--gold))]/60 text-[hsl(var(--gold))] font-display font-black text-sm tracking-widest hover:bg-[hsl(var(--muted))]/70 transition-colors">
              <X size={14} /> {t('endGoldenPointAnimation')}
            </button>
          )}

          {state.status === 'paused' && !state.awaitingRoundStart && (
            <div className="flex items-center gap-2 mt-1 px-4 py-1.5 rounded-lg bg-[hsl(var(--warning))]/20 border border-[hsl(var(--warning))]/40">
              <Clock size={14} className="text-[hsl(var(--warning))]" />
              <span className="text-sm font-display font-bold text-[hsl(var(--warning))]">{t('paused')}</span>
            </div>
          )}

          {state.status === 'kyeshi' && savedTime !== null && (
            <div className="flex items-center gap-2 mt-1">
              <Clock size={12} className="text-[hsl(var(--warning))]" />
              <span className="text-xs text-[hsl(var(--warning))] font-display">Match time saved: {formatTime(savedTime)}</span>
            </div>
          )}

          {isLast10Seconds && (
            <div className="text-xs text-[hsl(var(--destructive))] font-display font-bold animate-pulse mt-1">
              ⚡ {t('last10sec')}
            </div>
          )}

          <div className="flex items-center gap-3 mt-3">
            {(state.status === 'waiting' || state.status === 'paused') && (
              <button onClick={handleStart} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] font-semibold text-sm">
                <Play size={16} /> {state.status === 'waiting' ? t('shijak') : state.awaitingRoundStart ? `${t('startRound')} ${state.currentRound + 1}` : t('resume')}
              </button>
            )}
            {state.status === 'fighting' && (
              <button onClick={() => dispatch({ type: 'PAUSE' })} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] font-semibold text-sm">
                <Pause size={16} /> {t('kallyeo')}
              </button>
            )}
            {state.status === 'kyeshi' && (
              <div className="flex gap-2">
                <button onClick={() => handleResumeFromKyeshi(true)} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] font-semibold text-sm">
                  <Play size={16} /> Resume ({savedTime !== null ? formatTime(savedTime) : ''})
                </button>
                <button onClick={() => handleResumeFromKyeshi(false)} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] font-semibold text-xs">
                  <SkipForward size={14} /> Continue Current
                </button>
              </div>
            )}
            {(state.status === 'doctor' || state.status === 'ivr') && state.status !== 'ivr' && (
              <button onClick={() => {
                // KPNP PSS behavior: ending a Doctor call automatically starts
                // Kyeshi (injury time), rather than dropping straight back to
                // Time Out — the referee then ends Kyeshi when ready.
                const used = state.kyeshiUsedThisRound || 0;
                const kyeshiRemaining = Math.max(0, state.config.kyeshiTime - used);
                if (kyeshiRemaining > 0) {
                  dispatch({ type: 'SET_KYESHI' });
                } else if (savedTime !== null) {
                  dispatch({ type: 'SET_STATE', state: { ...state, status: 'paused', timeRemaining: savedTime } });
                  setSavedTime(null);
                } else dispatch({ type: 'RESUME' });
              }} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] font-semibold text-sm animate-pulse">
                <Play size={16} /> {t('resume')}
              </button>
            )}
            <button onClick={handleKyeshi}
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] font-semibold text-sm">
              <AlertTriangle size={14} /> {t('kyeshi')}
            </button>
            <button onClick={() => { if (state.status === 'fighting' || state.status === 'paused') setSavedTime(state.timeRemaining); dispatch({ type: 'DOCTOR_CALL' }); }}
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] font-semibold text-sm">
              <Stethoscope size={14} /> {t('doctor')}
            </button>
            {state.status === 'rest' && (
              <button onClick={handleSkipRest}
                className="flex items-center gap-1 px-3 py-2 rounded-lg bg-[hsl(var(--info))]/20 text-[hsl(var(--info))] font-semibold text-sm">
                <FastForward size={14} /> Skip Rest
              </button>
            )}
          </div>

          {/* Komz Penalty Buttons */}
          <div className="flex gap-2 mt-2">
            <button onClick={() => setShowKomz(showKomz === 'chung' ? null : 'chung')}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] font-semibold text-xs border border-[hsl(var(--warning))]/30">
              <Shield size={12} /> {t('komz')} → {t('blue')}
            </button>
            <button onClick={() => setShowKomz(showKomz === 'hong' ? null : 'hong')}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] font-semibold text-xs border border-[hsl(var(--warning))]/30">
              <Shield size={12} /> {t('komz')} → {t('red')}
            </button>
          </div>

          {/* Komz decision panel */}
          {showKomz && (
            <div className="mt-2 p-3 rounded-lg border-2 border-[hsl(var(--warning))]/50 bg-[hsl(var(--warning))]/10 w-full max-w-md animate-fade-in">
              <div className="text-center font-display text-sm text-[hsl(var(--warning))] mb-2">
                {isLast10Seconds ? `⚡ ${t('criticalDecisionMode')}` : t('komz')} — {showKomz.toUpperCase()} {t('penalties')}
              </div>
              <div className="flex gap-2 justify-center">
                {(state.config.penaltyScheme ?? 'binary') === 'single' ? (
                  <button onClick={() => handleKomz(showKomz, 1)}
                    className="px-4 py-2 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] font-semibold text-sm border border-[hsl(var(--destructive))]/40 active:scale-95">
                    {t('komzSingle')}
                  </button>
                ) : (
                  <>
                    <button onClick={() => handleKomz(showKomz, 1)}
                      className="px-4 py-2 rounded-lg bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] font-semibold text-sm border border-[hsl(var(--warning))]/40 active:scale-95">
                      {t('komz1')}
                    </button>
                    {isLast10Seconds && (
                      <button onClick={() => handleKomz(showKomz, 2)}
                        className="px-4 py-2 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] font-semibold text-sm border border-[hsl(var(--destructive))]/40 active:scale-95 animate-pulse">
                        {t('komz2')}
                      </button>
                    )}
                  </>
                )}
              </div>
              <button onClick={() => setShowKomz(null)} className="w-full text-xs text-[hsl(var(--muted-foreground))] mt-2">{t('cancel')}</button>
            </div>
          )}

          {/* SINGLE PLAYER CALL + MATCHUP — Main Referee is the ONLY controller
              of these; Broadcast/Public Scoreboard only ever display them.
              Available for any match type, not just Par Équipe. */}
          <div className="mt-3 w-full max-w-2xl flex justify-center">
            <MainRefereeCallPanel state={state} dispatch={dispatch} />
          </div>

          {/* IVR / Video Replay coach cards — one chip per remaining challenge; deducted on reject */}
          <div className="flex items-center gap-3 mt-2">
            {(['chung', 'hong'] as PlayerColor[]).map(color => {
              const quota = state[color].ivrQuota;
              const total = state.config.ivrQuota;
              const isChung = color === 'chung';
              return (
                <button key={color} onClick={() => handleIVR(color)} disabled={quota <= 0 || state.status === 'ivr'}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-semibold text-xs border disabled:opacity-30 active:scale-95 transition-all ${
                    isChung
                      ? 'bg-[hsl(var(--chung))]/15 text-[hsl(var(--chung))] border-[hsl(var(--chung))]/40'
                      : 'bg-[hsl(var(--hong))]/15 text-[hsl(var(--hong))] border-[hsl(var(--hong))]/40'
                  }`}>
                  <Video size={12} />
                  <span>IVR {isChung ? t('blue') : t('red')}</span>
                  <span className="flex items-center gap-1 ms-1" aria-label={`${quota} cards left`}>
                    {Array.from({ length: Math.max(total, quota) }, (_, i) => (
                      <span key={i} className={`inline-block w-3 h-4 rounded-sm border ${
                        i < quota
                          ? isChung
                            ? 'bg-[hsl(var(--chung))] border-white/60 shadow-[0_0_6px_hsl(var(--chung)/0.7)]'
                            : 'bg-[hsl(var(--hong))] border-white/60 shadow-[0_0_6px_hsl(var(--hong)/0.7)]'
                          : 'bg-transparent border-white/20'
                      }`} />
                    ))}
                  </span>
                  <span className="tabular-nums opacity-80">({quota}/{total})</span>
                </button>
              );
            })}
          </div>

          {/* IVR Decision Panel with Accept/Reject */}
          {state.status === 'ivr' && (
            <div className="mt-3 p-3 rounded-lg border border-[hsl(var(--primary))]/50 bg-[hsl(var(--primary))]/10 w-full max-w-md">
              <div className="text-center font-display text-sm text-[hsl(var(--primary))] mb-2">
                📹 {t('ivr')} — VIDEO REPLAY
                {ivrRequester && (
                  <span className={`ms-2 px-2 py-0.5 rounded text-xs ${ivrRequester === 'chung' ? 'bg-[hsl(var(--chung))]/25 text-[hsl(var(--chung))]' : 'bg-[hsl(var(--hong))]/25 text-[hsl(var(--hong))]'}`}>
                    Requested by {ivrRequester.toUpperCase()}
                  </span>
                )}
              </div>
              {ivrDecision === null ? (
                <div className="flex gap-2 justify-center">
                  <button onClick={() => handleIVRDecision('accept')}
                    className="px-6 py-3 rounded-lg bg-[hsl(var(--success))]/20 text-[hsl(var(--success))] font-semibold text-lg flex items-center gap-2 active:scale-95">
                    <Check size={20} /> ACCEPT
                  </button>
                  <button onClick={() => handleIVRDecision('reject')}
                    className="px-6 py-3 rounded-lg bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))] font-semibold text-lg flex items-center gap-2 active:scale-95">
                    <X size={20} /> REJECT
                  </button>
                </div>
              ) : (
                <div className={`text-center font-display text-lg font-bold ${ivrDecision === 'accept' ? 'text-[hsl(var(--success))]' : 'text-[hsl(var(--destructive))]'}`}>
                  {ivrDecision === 'accept' ? '✓ ACCEPTED' : '✗ REJECTED'}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 mt-2 flex-wrap justify-center">
            {state.status !== 'finished' && state.status !== 'waiting' && (
              <button onClick={() => dispatch({ type: 'END_ROUND' })}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] font-semibold text-xs">
                <SkipForward size={12} /> {t('endRound')}
              </button>
            )}
            {state.status === 'paused' && (
              <>
                <button onClick={() => handleKO('chung')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--chung))]/20 text-[hsl(var(--chung))] font-semibold text-xs border border-[hsl(var(--chung))]/30">
                  <Zap size={12} /> KO → {t('blue')}
                </button>
                <button onClick={() => handleKO('hong')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--hong))]/20 text-[hsl(var(--hong))] font-semibold text-xs border border-[hsl(var(--hong))]/30">
                  <Zap size={12} /> KO → {t('red')}
                </button>
              </>
            )}
            {getCurrentRoundScore(state, 'chung') === getCurrentRoundScore(state, 'hong') && state.status !== 'waiting' && state.status !== 'finished' && (
              <button onClick={handleAITiebreak}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--gold))]/20 text-[hsl(var(--gold))] font-semibold text-xs border border-[hsl(var(--gold))]/30 animate-pulse">
                <Brain size={12} /> {t('aiTiebreaker')} (R{state.currentRound})
              </button>
            )}
            {state.status === 'finished' && (
              <button onClick={handleExportPDF}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--gold))]/20 text-[hsl(var(--gold))] font-semibold text-xs">
                <FileText size={12} /> {t('exportPDF')}
              </button>
            )}
            <button onClick={() => {
                const tournamentId = state.status === 'finished' ? state.tournamentId : undefined;
                dispatch({ type: 'RESET' });
                setWinnerCountdown(null);
                if (tournamentId) navigate('/tournament', { state: { continueTournamentId: tournamentId } });
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))] font-semibold text-xs">
              <RotateCcw size={12} /> {t('reset')}
            </button>
          </div>
        </div>

        {/* Referee Decision Dialog */}
        {showRefereeDecision && aiResult && (
          <div className="panel p-4 border-[hsl(var(--gold))]/30 animate-fade-in border-2">
            <div className="flex items-center gap-2 mb-3">
              <Brain size={16} className="text-[hsl(var(--gold))]" />
              <h3 className="font-display text-sm font-bold text-[hsl(var(--gold))]">⚖️ DRAW — {t('round')} {refereeDecisionRound} — Referee Decision Required</h3>
              <button onClick={() => { setShowRefereeDecision(false); setAiResult(null); }} className="ms-auto text-xs text-[hsl(var(--muted-foreground))]">✕</button>
            </div>
            <div className="mb-3 p-3 rounded-lg bg-[hsl(var(--secondary))]/50">
              <p className="text-xs text-[hsl(var(--muted-foreground))] mb-2">📊 AI Analysis:</p>
              <p className="text-sm text-[hsl(var(--foreground))] mb-2">{aiResult.reason}</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded bg-[hsl(var(--chung))]/10 text-[hsl(var(--chung))]">
                  🔵 {t('blue')}: Advantage {aiResult.chungAdvantage} | Quality {aiResult.details.chungStrikeQuality} | High {aiResult.details.chungHighStrikes} | Pen {aiResult.details.chungPenalties}
                </div>
                <div className="p-2 rounded bg-[hsl(var(--hong))]/10 text-[hsl(var(--hong))]">
                  🔴 {t('red')}: Advantage {aiResult.hongAdvantage} | Quality {aiResult.details.hongStrikeQuality} | High {aiResult.details.hongHighStrikes} | Pen {aiResult.details.hongPenalties}
                </div>
              </div>
            </div>
            <div className="text-center mb-2">
              <p className="text-sm font-display text-[hsl(var(--foreground))] font-bold">Who wins this round?</p>
            </div>
            <div className="flex gap-3 justify-center">
              <button onClick={() => handleRefereeDecision('chung')}
                className="flex-1 py-3 rounded-xl bg-[hsl(var(--chung))]/20 text-[hsl(var(--chung))] font-display font-bold text-lg border-2 border-[hsl(var(--chung))]/50 hover:bg-[hsl(var(--chung))]/30 active:scale-95 transition-all">
                🔵 CHUNG — Apply
              </button>
              <button onClick={() => handleRefereeDecision('hong')}
                className="flex-1 py-3 rounded-xl bg-[hsl(var(--hong))]/20 text-[hsl(var(--hong))] font-display font-bold text-lg border-2 border-[hsl(var(--hong))]/50 hover:bg-[hsl(var(--hong))]/30 active:scale-95 transition-all">
                🔴 HONG — Apply
              </button>
            </div>
          </div>
        )}

        {/* Calling next players — Par Équipe "rotation" mode announces who's
            entering for the upcoming round before it starts, each in a
            frame colored for their side, with VS between them. */}
        {state.awaitingRoundStart && state.teamMode === 'rotation' && state.teamRoster && (() => {
          const nextIdx = state.currentRound; // 0-based index of the round about to start
          const nextChung = getRotationEntryForRound(state.teamRoster!.chung, nextIdx);
          const nextHong = getRotationEntryForRound(state.teamRoster!.hong, nextIdx);
          return (
            <div className="panel p-4 border-2 border-[hsl(var(--gold))]/40">
              <div className="text-center text-xs font-display font-bold text-[hsl(var(--gold))] uppercase tracking-widest mb-3">
                {t('callPlayers')} — {t('round')} {state.currentRound + 1}
              </div>
              <div className="flex items-center justify-center gap-4">
                <div className="flex-1 max-w-[220px] text-center p-3 rounded-xl border-2 border-[hsl(var(--chung))]/60 bg-[hsl(var(--chung))]/10">
                  <div className="text-[10px] font-bold uppercase text-[hsl(var(--chung))]">CHUNG (청)</div>
                  <div className="font-display font-bold text-[hsl(var(--foreground))] mt-1 truncate">{nextChung?.name || 'TBD'}</div>
                  {nextChung?.nationality && <div className="text-[10px] text-[hsl(var(--muted-foreground))]">{nextChung.nationality}</div>}
                </div>
                <div className="font-display font-black text-lg text-[hsl(var(--muted-foreground))]">VS</div>
                <div className="flex-1 max-w-[220px] text-center p-3 rounded-xl border-2 border-[hsl(var(--hong))]/60 bg-[hsl(var(--hong))]/10">
                  <div className="text-[10px] font-bold uppercase text-[hsl(var(--hong))]">HONG (홍)</div>
                  <div className="font-display font-bold text-[hsl(var(--foreground))] mt-1 truncate">{nextHong?.name || 'TBD'}</div>
                  {nextHong?.nationality && <div className="text-[10px] text-[hsl(var(--muted-foreground))]">{nextHong.nationality}</div>}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Reveal Team Winner — Par Équipe "rotation": every roster player on
            both teams has now played all their rounds. The match freezes
            here (no result yet) until the operator presses this button,
            which computes the winner by total point difference and
            broadcasts the reveal to the public screen. */}
        {state.awaitingTeamReveal && (
          <div className="panel p-4 border-2 border-[hsl(var(--gold))]/50 text-center space-y-2">
            <div className="font-display font-bold text-sm text-[hsl(var(--gold))] uppercase tracking-widest">
              انتهت جولات جميع اللاعبين
            </div>
            <div className="text-xs text-[hsl(var(--muted-foreground))]">
              🔵 {state.teamNames?.chung || 'CHUNG'}: {state.chung.totalScore} — {state.hong.totalScore} :{state.teamNames?.hong || 'HONG'} 🔴
            </div>
            <button onClick={() => dispatch({ type: 'REVEAL_TEAM_RESULT' })}
              className="w-full py-3 rounded-xl gradient-gold text-[hsl(var(--accent-foreground))] font-display font-bold text-lg active:scale-95 transition-all">
              🏆 إظهار الفريق الفائز
            </button>
          </div>
        )}

        {/* Players. Hong (red) on the left, Chung (blue) on the right — the
            public/audience scoreboard intentionally keeps the opposite
            (blue-left/red-right) layout; this swap applies only to the
            operator-facing screens (Operator/Judge/Admin). */}
        <div className="grid grid-cols-2 gap-3">
          <PlayerPanel color="hong" keyMap={keyMap} />
          <PlayerPanel color="chung" keyMap={keyMap} />
        </div>

        {/* Score log */}
        <div className="panel p-3">
          <h3 className="text-xs font-display font-bold text-[hsl(var(--muted-foreground))] mb-2">{t('scoreLog')}</h3>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {state.events.length === 0 ? (
              <p className="text-xs text-[hsl(var(--muted-foreground))] text-center py-2">{t('noScoresYet')}</p>
            ) : (
              [...state.events].reverse().map(event => (
                <div key={event.id} className="flex items-center justify-between text-xs py-1 border-b border-[hsl(var(--border))]/50">
                  <span className={`flex items-center gap-1 ${event.player === 'chung' ? 'text-[hsl(var(--chung))]' : 'text-[hsl(var(--hong))]'}`}>
                    {SCORE_ICONS[event.type]} {SCORE_LABELS[event.type]}
                  </span>
                  <span className="text-[hsl(var(--muted-foreground))]">R{event.round} • {formatTime(event.time)} • +{event.points}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* KO animation */}
      {koAnimation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[hsl(var(--background))]/90 animate-fade-in">
          <div className="text-center">
            <div className="font-display text-[80px] font-black text-[hsl(var(--destructive))]" style={{ animation: 'pulseScore 0.8s ease-in-out infinite' }}>{t('ko')}</div>
            <div className="text-xl text-[hsl(var(--foreground))]/60 font-display">{t('knockout')}</div>
          </div>
        </div>
      )}

      {showResultView && (
        <ResultView
          competitionName={state.competitionName || ''}
          initialMatchNumber={resultViewFocusMatch}
          onClose={() => { setShowResultView(false); setResultViewFocusMatch(undefined); }}
        />
      )}

      {/* Round end banner */}
      {roundEndCountdown !== null && roundEndCountdown > 0 && roundWinner && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 animate-fade-in px-8 py-4 rounded-2xl backdrop-blur-lg" style={{
          background: roundWinner === 'chung' ? 'hsl(var(--chung) / 0.85)' : 'hsl(var(--hong) / 0.85)',
        }}>
          <div className="text-center text-white font-display">
            <div className="text-sm opacity-70">{t('round')} {state.roundWinners.length > 0 ? state.roundWinners[state.roundWinners.length - 1].round : state.currentRound - 1}</div>
            <div className="text-2xl font-black">🔵 {chungRoundWins} — {hongRoundWins} 🔴</div>
            <div className="text-xs opacity-60 mt-1">{roundEndCountdown}s</div>
          </div>
        </div>
      )}

      {/* Winner overlay — kept intentionally SIMPLE: a color flash for the
          winning side, trophy, name/score, and the action buttons the
          referee actually needs (Back / New match / PDF / MVP). The
          round-by-round breakdown grid and the full roster name-pill list
          that used to sit here were removed — that detail already lives on
          the referee's own dashboard and just cluttered this reveal; the
          "Rounds: 🔵 x — y 🔴" line below still gives the round tally. */}
      {state.status === 'finished' && state.result && (
        <div className={`fixed inset-0 flex items-center justify-center z-50 ${
          state.result.winner === 'chung' ? 'bg-[hsl(var(--chung))]' : 'bg-[hsl(var(--hong))]'
        }`} style={{ animation: 'refWinnerFadeIn 0.4s ease-out' }}>
          <style>{`@keyframes refWinnerFadeIn { 0%{opacity:0} 100%{opacity:1} }
            @keyframes refWinnerPop { 0%{opacity:0;transform:scale(0.92) translateY(8px)} 100%{opacity:1;transform:scale(1) translateY(0)} }`}</style>
          <div className="text-center p-8" style={{ animation: 'refWinnerPop 0.5s cubic-bezier(0.2,0.7,0.25,1) both' }}>
            <div className="text-[60px] leading-none mb-4">🏆</div>
            <div className="text-lg font-display text-[hsl(var(--foreground))]/90 mb-2">{t('winner')}</div>
            {/* Par Équipe: team photo + club logo, same identity as the
                public screen's own winner reveal — not just the individual
                flag/name, which meant nothing when the "winner" is a team. */}
            {state.teamMode === 'rotation' && !!state.teamNames && (state.teamLogos?.[state.result.winner] || state.clubLogos?.[state.result.winner]) && (
              <div className="relative mx-auto mb-3" style={{ width: 72, height: 72 }}>
                <img src={state.teamLogos?.[state.result.winner] || state.clubLogos?.[state.result.winner]} alt=""
                  className="w-full h-full rounded-2xl object-cover" style={{ border: '3px solid rgba(255,255,255,0.85)' }}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                {state.clubLogos?.[state.result.winner] && state.teamLogos?.[state.result.winner] && state.clubLogos[state.result.winner] !== state.teamLogos[state.result.winner] && (
                  <img src={state.clubLogos[state.result.winner]} alt="" className="absolute rounded-full object-cover bg-black"
                    style={{ width: '38%', height: '38%', bottom: '-8%', right: '-8%', border: '2px solid rgba(255,255,255,0.85)' }} />
                )}
              </div>
            )}
            <div className="text-4xl font-display font-black text-[hsl(var(--foreground))] mb-2 flex items-center justify-center gap-3">
              {!(state.teamMode === 'rotation' && !!state.teamNames) && (
                <FlagImage code={state[state.result.winner].player.nationality} size={64} className="h-10 w-14" />
              )}
              {state.teamMode === 'rotation' && state.teamNames ? state.teamNames[state.result.winner] : (state[state.result.winner].player.name || state.result.winner.toUpperCase())}
            </div>
            <div className="text-[hsl(var(--foreground))]/70 text-sm mb-1">
              {state.teamMode === 'rotation' && !!state.teamNames
                ? (state[state.result.winner].player.club || '')
                : `(${state[state.result.winner].player.nationality})`}
            </div>
            <div className="text-[hsl(var(--foreground))] font-display text-3xl mb-2">
              {state.result.finalScore.chung} — {state.result.finalScore.hong}
            </div>

            <div className="text-sm text-[hsl(var(--gold))] mb-2 font-display">
              {t('winBy')} {state.result.method} • Rounds: 🔵 {chungRoundWins} — {hongRoundWins} 🔴
            </div>
            
            {winnerCountdown !== null && (
              <div className="text-[hsl(var(--foreground))]/50 text-sm font-display mb-4">
                {t('nextMatch')} in {winnerCountdown}s
              </div>
            )}

            {/* MVP (أفضل لاعب في المباراة) — only offered for Par Équipe
                matches (teamRoster present), since it's computed from each
                roster player's per-round points/warnings. Pressing it
                reveals a broadcast card on the public screen; the referee
                sees the same result right here too. */}
            {!!state.teamRoster && (
              <div className="mb-3">
                {!state.mvpReveal ? (
                  <button onClick={() => dispatch({ type: 'REVEAL_MVP' })}
                    className="px-6 py-3 rounded-xl bg-[hsl(var(--gold))]/25 border border-[hsl(var(--gold))]/60 text-[hsl(var(--foreground))] font-bold text-sm backdrop-blur flex items-center gap-2 mx-auto">
                    🏅 أفضل لاعب في المباراة / Reveal MVP
                  </button>
                ) : (
                  <div className="inline-flex flex-col gap-1.5 items-center rounded-xl px-4 py-3 bg-black/25 border border-[hsl(var(--gold))]/40">
                    {state.mvpReveal.best && (
                      <div className="text-sm font-display text-[hsl(var(--foreground))]">
                        🏅 MVP: <span className="font-black text-[hsl(var(--gold))]">{state.mvpReveal.best.name}</span>
                        {' '}({state.mvpReveal.best.points} نقطة{state.mvpReveal.best.side === 'chung' ? ' · 🔵' : ' · 🔴'})
                      </div>
                    )}
                    {state.mvpReveal.fairPlay && (
                      <div className="text-xs font-display text-[hsl(var(--foreground))]/70">
                        ✅ اللعب النظيف: <span className="font-bold">{state.mvpReveal.fairPlay.name}</span>
                        {' '}({state.mvpReveal.fairPlay.gamjeom} إنذار)
                      </div>
                    )}
                    <button onClick={() => dispatch({ type: 'CLEAR_MVP' })}
                      className="mt-1 text-[10px] text-[hsl(var(--foreground))]/50 underline">إخفاء</button>
                  </div>
                )}
              </div>
            )}

            {/* Pool MVP (أفضل لاعب في البولة) — same Par Équipe gate as
                the match MVP above, plus a real (non-local) tournament,
                since totals are read from Supabase across every match
                played in it. Separate button/card: this is a different,
                cross-match statistic, not a replacement for match MVP. */}
            {!!state.teamRoster && !!state.tournamentId && !isLocalTournamentId(state.tournamentId) && (
              <div className="mb-3">
                {!state.poolMvpReveal ? (
                  <button onClick={handleRevealPoolMvp} disabled={poolMvpLoading}
                    title="يجمع نقاط/إنذارات كل لاعب عبر كل مباريات البولة في هذه البطولة"
                    className="px-6 py-3 rounded-xl bg-[hsl(var(--gold))]/15 border border-[hsl(var(--gold))]/45 text-[hsl(var(--foreground))] font-bold text-sm backdrop-blur flex items-center gap-2 mx-auto disabled:opacity-50">
                    🏆 {poolMvpLoading ? 'جارِ الجلب...' : 'أفضل لاعب في البولة / Pool MVP'}
                  </button>
                ) : (
                  <div className="inline-flex flex-col gap-1.5 items-center rounded-xl px-4 py-3 bg-black/25 border border-[hsl(var(--gold))]/30">
                    {state.poolMvpReveal.best && (
                      <div className="text-sm font-display text-[hsl(var(--foreground))]">
                        🏆 Pool MVP: <span className="font-black text-[hsl(var(--gold))]">{state.poolMvpReveal.best.name}</span>
                        {' '}({state.poolMvpReveal.best.points} نقطة عبر {state.poolMvpReveal.best.matchesPlayed} مباراة)
                      </div>
                    )}
                    {state.poolMvpReveal.fairPlay && (
                      <div className="text-xs font-display text-[hsl(var(--foreground))]/70">
                        ✅ اللعب النظيف في البولة: <span className="font-bold">{state.poolMvpReveal.fairPlay.name}</span>
                        {' '}({state.poolMvpReveal.fairPlay.gamjeom} إنذار)
                      </div>
                    )}
                    <button onClick={() => dispatch({ type: 'CLEAR_POOL_MVP' })}
                      className="mt-1 text-[10px] text-[hsl(var(--foreground))]/50 underline">إخفاء</button>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-3 justify-center">
              <button onClick={() => setWinnerCountdown(null)}
                className="px-6 py-3 rounded-xl bg-white/10 text-[hsl(var(--foreground))] font-bold text-sm backdrop-blur">← Back</button>
              <button onClick={() => {
                  const tournamentId = state.tournamentId;
                  dispatch({ type: 'RESET' });
                  setWinnerCountdown(null);
                  if (tournamentId) navigate('/tournament', { state: { continueTournamentId: tournamentId } });
                }}
                className="px-6 py-3 rounded-xl bg-[hsl(var(--foreground))]/20 text-[hsl(var(--foreground))] font-bold text-lg backdrop-blur">
                {state.tournamentId ? 'Return to Tournament' : t('newMatch')}
              </button>
              <button onClick={handleExportPDF}
                className="px-6 py-3 rounded-xl bg-[hsl(var(--gold))]/30 text-[hsl(var(--foreground))] font-bold text-lg backdrop-blur flex items-center gap-2">
                <FileText size={18} /> PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert overlay */}
      {alertActive && (
        <div className="fixed inset-0 bg-[hsl(var(--destructive))]/20 backdrop-blur-sm flex items-center justify-center z-40 animate-fade-in">
          <div className="text-center p-8 panel">
            <AlertTriangle className="mx-auto text-[hsl(var(--warning))] mb-4" size={48} />
            <div className="font-display text-xl text-[hsl(var(--warning))] mb-4">⚠ {t('judgeAlert')}</div>
            <button onClick={() => setAlertActive(false)} className="px-6 py-2 rounded-lg bg-[hsl(var(--warning))]/20 text-[hsl(var(--warning))] font-bold">OK</button>
          </div>
        </div>
      )}

      {/* ===== LIVE MINI PREVIEW — a real, scaled-down instance of the public
          scoreboard, rendered from the exact same MatchContext state as the
          audience screen. Since it's the same React tree (not a separate
          window), it updates in perfect lock-step with every score/timer/
          status change — no polling, no IPC round-trip. ===== */}
      {showMiniPreview && (
        <div
          className="fixed z-[80] rounded-xl overflow-hidden shadow-2xl border-2 border-[hsl(var(--info))]/50 bg-black animate-fade-in"
          style={previewPos
            ? { width: 360, left: previewPos.x, top: previewPos.y }
            : { width: 360, bottom: '1rem', insetInlineEnd: '1rem' }}
        >
          <div
            onMouseDown={(e) => {
              const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
              previewDragRef.current = { startX: e.clientX, startY: e.clientY, origX: rect.left, origY: rect.top };
              const onMove = (ev: MouseEvent) => {
                if (!previewDragRef.current) return;
                const { startX, startY, origX, origY } = previewDragRef.current;
                const x = Math.max(0, Math.min(window.innerWidth - 360, origX + (ev.clientX - startX)));
                const y = Math.max(0, Math.min(window.innerHeight - 202.5 - 40, origY + (ev.clientY - startY)));
                setPreviewPos({ x, y });
              };
              const onUp = () => {
                previewDragRef.current = null;
                setPreviewPos(pos => {
                  try { if (pos) localStorage.setItem('kyorugi_preview_pos', JSON.stringify(pos)); } catch { /* ignore */ }
                  return pos;
                });
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            className="flex items-center justify-between px-2 py-1 bg-[hsl(var(--info))]/20 cursor-move select-none"
            title="اسحب لتحريك النافذة"
          >
            <span className="text-[10px] font-display font-bold text-[hsl(var(--info))] tracking-wider flex items-center gap-1">
              <Eye size={11} /> LIVE PREVIEW — PUBLIC SCREEN
            </span>
            <button onClick={() => setShowMiniPreview(false)} className="text-[hsl(var(--info))]/70 hover:text-[hsl(var(--info))]">
              <X size={12} />
            </button>
          </div>
          <div style={{ width: 360, height: 202.5, overflow: 'hidden', position: 'relative', pointerEvents: 'none' }}>
            <div style={{ width: 1920, height: 1080, transform: 'scale(0.1875)', transformOrigin: 'top left' }}>
              <PublicScoreboard isMiniPreview />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
