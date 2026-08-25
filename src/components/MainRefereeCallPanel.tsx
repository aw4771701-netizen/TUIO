import React, { useMemo, useState } from 'react';
import { Radio, RotateCcw, Swords, Users, UserCheck, X, Square, RadioTower, PlayCircle, StopCircle, ShieldCheck, ChevronDown, ChevronUp, ArrowLeftRight, MonitorPlay } from 'lucide-react';
import { MatchState, PlayerColor, CallPlayerSelection } from '@/types/tkd';
import PublicDisplayControl from './PublicDisplayControl';
import ParEquipeSaveMatch from './ParEquipeSaveMatch';
import { isParEquipeMatch } from '@/lib/par-equipe-save';
import { canManuallyChangePlayer } from '@/context/MatchContext';

interface Props {
  state: MatchState;
  dispatch: React.Dispatch<any>;
}

function getRoster(state: MatchState, side: PlayerColor): CallPlayerSelection[] {
  const teamName = state.teamNames?.[side];
  const teamLogo = state.teamLogos?.[side];
  const clubName = state.clubNames?.[side] || state[side].player.club;
  const clubLogo = state.clubLogos?.[side] || state[side].player.clubLogo;
  const teamCountry = state.teamCountry?.[side];

  const teamRoster = state.teamRoster?.[side];
  if (teamRoster && teamRoster.length > 0) {
    return teamRoster.map((p) => ({
      name: p.name,
      nationality: p.nationality,
      country: p.nationality || teamCountry,
      playerNumber: p.playerNumber,
      seedNumber: p.seedNumber,
      photo: p.photo,
      category: state.weightCategory || state[side].player.category,
      teamName,
      teamLogo,
      clubName,
      clubLogo,
      rounds: Math.max(1, p.rounds || 1),
    }));
  }

  const p = state[side].player;
  if (!p?.name) return [];
  return [{
    name: p.name,
    nationality: p.nationality,
    country: p.nationality || teamCountry,
    playerNumber: p.playerNumber,
    seedNumber: p.seedNumber,
    photo: p.photo || p.photoUrl,
    category: state.weightCategory || p.category,
    teamName,
    teamLogo: teamLogo || p.teamLogo,
    clubName,
    clubLogo: clubLogo || p.clubLogo,
    rounds: 1,
  }];
}

function isAnimationBusy(state: MatchState) {
  return !!state.callAnimation
    || state.singlePlayerCall?.status === 'calling'
    || state.matchupAnimation?.status === 'showing';
}

function TeamCallSection({ state, dispatch }: Props) {
  const busy = isAnimationBusy(state);
  const statuses = state.teamCallStatus || { chung: 'idle', hong: 'idle' };
  const showPlayers = state.teamCallShowPlayers !== false;

  const callTeam = (side: PlayerColor) => {
    if (busy) return;
    dispatch({ type: 'CALL_TEAM', side });
  };

  return (
    <section className="rounded-2xl border border-[hsl(var(--gold))]/25 bg-black/20 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users size={17} className="text-[hsl(var(--gold))]" />
          <div>
            <h3 className="font-display font-black text-sm tracking-wide">TEAM CALL — استدعاء الفريق</h3>
            <p className="text-[10px] text-muted-foreground">MAIN REFEREE ONLY · BROADCAST DISPLAY ONLY</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_TEAM_CALL_SHOW_PLAYERS', show: !showPlayers })}
          className="rounded-full border-2 px-3 py-1.5 text-[11px] font-black tracking-wide transition-all"
          style={{
            color: showPlayers ? '#39ff6a' : 'rgba(255,255,255,.65)',
            borderColor: showPlayers ? '#39ff6a' : 'rgba(255,255,255,.2)',
            background: showPlayers ? 'rgba(57,255,106,.08)' : 'rgba(255,255,255,.04)',
          }}
          title="Controls only the team roster content. It does not change the animation."
        >
          SHOW PLAYERS: {showPlayers ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {(['chung', 'hong'] as PlayerColor[]).map((side) => {
          const red = side === 'hong';
          const accent = red ? 'hsl(var(--hong))' : 'hsl(var(--chung))';
          const status = statuses[side];

          return (
            <div
              key={side}
              className="rounded-xl border-2 p-3 flex items-center justify-between gap-3"
              style={{ borderColor: `${accent}55`, background: `${accent}0d` }}
            >
              <div className="min-w-0">
                <div className="font-display font-black text-xs tracking-[.18em]" style={{ color: accent }}>
                  {red ? 'RED TEAM' : 'BLUE TEAM'}
                </div>
                <div className="mt-1 truncate text-sm font-bold">
                  {state.teamNames?.[side] || (red ? 'RED TEAM' : 'BLUE TEAM')}
                </div>
                <div
                  className="mt-1 text-[10px] font-black uppercase tracking-wider"
                  style={{ color: status === 'called' ? '#39ff6a' : status === 'calling' ? accent : 'rgba(255,255,255,.4)' }}
                >
                  {status === 'called' ? '✓ TEAM CALLED' : status === 'calling' ? 'WAITING FOR REFEREE CONFIRMATION' : 'STANDBY'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {status !== 'calling' && !busy && (
                  <button
                    type="button"
                    disabled={busy || (red && statuses.chung !== 'called' && statuses.chung !== 'ready')}
                    onClick={() => callTeam(side)}
                    className="rounded-full px-4 py-2 text-xs font-black text-black disabled:opacity-30 disabled:cursor-not-allowed"
                    style={{ background: accent }}
                  >
                    CALL {red ? 'RED' : 'BLUE'} TEAM
                  </button>
                )}
                {status === 'called' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => dispatch({ type: 'REPLAY_TEAM_CALL', side })}
                    className="rounded-full border-2 border-white/20 p-2 text-white/80 disabled:opacity-30"
                    title="Replay team call"
                  >
                    <RotateCcw size={14} />
                  </button>
                )}
                {status === 'called' && statuses[side === 'chung' ? 'hong' : 'chung'] !== 'called' && !busy && (
                  <button type="button" onClick={() => dispatch({ type: 'CALL_TEAM', side: side === 'chung' ? 'hong' : 'chung' })} className="rounded-full border-2 px-3 py-2 text-[10px] font-black" style={{ borderColor: side === 'chung' ? 'hsl(var(--hong))' : 'hsl(var(--chung))', color: side === 'chung' ? 'hsl(var(--hong))' : 'hsl(var(--chung))' }}>
                    CALL NEXT {side === 'chung' ? 'RED' : 'BLUE'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}


function AudienceAnimationPreview({ state }: { state: MatchState }) {
  const call = state.callAnimation;
  const single = state.singlePlayerCall;
  const matchup = state.matchupAnimation;
  const blue = state.selectedCallPlayers?.chung || state.chung?.player;
  const red = state.selectedCallPlayers?.hong || state.hong?.player;
  const isTeam = call?.phase === 'team';
  const activeSide = call?.side || single?.side;
  const title = matchup?.status === 'showing'
    ? 'MATCHUP / VS'
    : isTeam
      ? `CALLING ${activeSide === 'chung' ? 'BLUE' : 'RED'} TEAM`
      : single
        ? `CALLING ${single.side === 'chung' ? 'BLUE' : 'RED'} PLAYER`
        : 'AUDIENCE STANDBY';

  const teamCard = (side: PlayerColor, player: any) => {
    const isRed = side === 'hong';
    const accent = isRed ? '#ff3344' : '#3aa7ff';
    const teamName = state.teamNames?.[side] || (isRed ? 'RED TEAM' : 'BLUE TEAM');
    const clubName = state.clubNames?.[side] || player?.club || '';
    const logo = state.teamLogos?.[side] || player?.teamLogo || '';
    const active = activeSide === side;
    const status = state.teamCallStatus?.[side] === 'called'
      ? 'CONFIRMED'
      : state.teamCallStatus?.[side] === 'calling'
        ? 'CALLING'
        : 'STANDBY';

    return (
      <div
        key={side}
        className="min-w-0 rounded-xl p-2.5 transition-all"
        style={{
          border: `1px solid ${accent}${active ? 'cc' : '55'}`,
          background: active ? `linear-gradient(145deg, ${accent}22, rgba(4,7,14,.95))` : 'rgba(4,7,14,.72)',
          boxShadow: active ? `0 0 28px ${accent}44` : 'none',
          opacity: active || !call ? 1 : .68,
        }}
      >
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black/50">
            {logo ? <img src={logo} alt="" className="h-full w-full object-contain p-1" /> : <span className="text-[9px] font-black" style={{ color: accent }}>{isRed ? 'RED' : 'BLUE'}</span>}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[10px] font-black tracking-widest" style={{ color: accent }}>{isRed ? 'RED TEAM' : 'BLUE TEAM'}</div>
            <div className="truncate text-xs font-bold text-white">{teamName}</div>
            {clubName && <div className="truncate text-[9px] text-white/45">{clubName}</div>}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between rounded-md bg-black/25 px-2 py-1 text-[8px] font-black tracking-widest">
          <span style={{ color: status === 'CONFIRMED' ? '#39ff6a' : accent }}>{status}</span>
          <span className="text-white/35">{state.teamRoster?.[side]?.length || 1} ATHLETES</span>
        </div>
      </div>
    );
  };

  return (
    <div className="mt-3 rounded-2xl border-2 border-[#ffd866]/25 bg-[#02050b] p-3 shadow-[0_0_40px_rgba(0,0,0,.35)]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MonitorPlay size={15} className="text-[#ffd866]" />
          <div>
            <div className="text-[11px] font-black tracking-[.14em] text-[#ffd866]">AUDIENCE LIVE PREVIEW</div>
            <div className="text-[9px] text-white/40">معاينة شاشة الجمهور — لا تغطي أزرار التحكم</div>
          </div>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[8px] font-black tracking-widest text-emerald-300">LIVE</span>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-white/10" style={{ aspectRatio: '16 / 7', background: 'radial-gradient(circle at 50% 45%, rgba(242,193,78,.12), transparent 35%), linear-gradient(135deg,#06152b 0%,#080a10 48%,#25060b 100%)' }}>
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
        <div className="absolute inset-x-3 top-2 flex items-center justify-between text-[7px] font-black tracking-[.2em] text-white/45">
          <span>WAB-TKD · PUBLIC DISPLAY</span>
          <span>MATCH {state.matchNumber || '—'} · R{state.currentRound || 1}</span>
        </div>

        <div className="absolute inset-x-3 bottom-3 top-8 grid grid-cols-[1fr_90px_1fr] gap-2">
          {teamCard('hong', red)}
          <div className="flex flex-col items-center justify-center text-center">
            <div className="text-[7px] font-black tracking-[.22em] text-white/40">{title}</div>
            <div className="mt-1 font-display text-3xl font-black italic text-white" style={{ textShadow: '0 0 18px rgba(255,255,255,.55)' }}>VS</div>
            <div className="mt-1 rounded-full border border-[#ffd866]/30 bg-[#ffd866]/10 px-2 py-0.5 text-[7px] font-black tracking-widest text-[#ffd866]">
              {matchup?.status === 'showing' ? 'WAITING REF' : state.autoCallSequence?.active ? 'AUTO' : 'MANUAL'}
            </div>
          </div>
          {teamCard('chung', blue)}
        </div>

        {(single || isTeam || matchup) && (
          <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[7px] font-black tracking-[.18em] text-white/55">
            {single?.playerName || call?.playerName || (matchup ? 'MATCH READY PREVIEW' : 'TEAM IDENTITY')}
          </div>
        )}
      </div>
    </div>
  );
}

function CallAnimationSettings({ state, dispatch }: Props) {
  const format = state.callDisplayConfig?.nameFormat || 'full';
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');

  const setFormat = (nameFormat: 'full' | 'initial' | 'large-initial' | 'stacked') =>
    dispatch({ type: 'SET_CALL_DISPLAY_CONFIG', callDisplayConfig: { nameFormat } });

  const active = state.callAnimation?.phase === 'team' ? state.callAnimation.side : undefined;
  const busy = isAnimationBusy(state);
  const autoActive = !!state.autoCallSequence?.active;

  const callSelectedPlayer = (side: PlayerColor) => {
    const selected = state.selectedCallPlayers?.[side];
    const player = selected || state[side]?.player;
    if (!player?.name) return;

    if (mode === 'auto') {
      // For Par Équipe, this launches the dedicated BLUE → RED player flow.
      // For a fresh match it launches the complete Team → Greeting → Player
      // → Matchup flow. The reducer keeps every referee confirmation stop.
      if (state.teamMode === 'rotation' || state.teamMode === 'substitution') {
        dispatch({ type: 'CALL_NEXT_ROUND_PLAYERS' });
      } else {
        dispatch({ type: 'START_AUTO_CALL_SEQUENCE' });
      }
      return;
    }

    dispatch({
      type: 'CALL_SINGLE_PLAYER',
      side,
      playerName: player.name,
      playerPhoto: selected?.photo || player.photo || player.photoUrl,
      playerNumber: selected?.playerNumber ?? player.playerNumber,
      seedNumber: selected?.seedNumber ?? player.seedNumber,
      category: selected?.category || state.weightCategory || player.category,
      teamName: selected?.teamName || state.teamNames?.[side],
      teamLogo: selected?.teamLogo || state.teamLogos?.[side] || player.teamLogo,
      clubName: selected?.clubName || state.clubNames?.[side] || player.club,
      clubLogo: selected?.clubLogo || state.clubLogos?.[side] || player.clubLogo,
      country: selected?.country || selected?.nationality || player.nationality || state.teamCountry?.[side],
    });
  };

  const confirm = () => {
    if (state.callAnimation?.phase === 'team') {
      dispatch({ type: 'COMPLETE_TEAM_CALL', side: state.callAnimation.side });
    } else if (state.autoCallSequence?.stage === 'GREETING') {
      dispatch({ type: 'COMPLETE_GREETING_WAIT' });
    } else if (state.singlePlayerCall?.status === 'called') {
      dispatch({ type: 'MARK_SINGLE_PLAYER_READY', side: state.singlePlayerCall.side });
    } else if (
      state.matchupAnimation?.status === 'showing'
      && state.playerCallStatus?.hong === 'ready'
      && state.playerCallStatus?.chung === 'ready'
    ) {
      dispatch({ type: 'MARK_MATCHUP_READY' });
    }
  };

  const confirmEnabled =
    state.callAnimation?.phase === 'team'
    || state.autoCallSequence?.stage === 'GREETING'
    || state.singlePlayerCall?.status === 'called'
    || (
      state.matchupAnimation?.status === 'showing'
      && state.playerCallStatus?.hong === 'ready'
      && state.playerCallStatus?.chung === 'ready'
    );

  return (
    <section className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-black tracking-[.18em] text-white/45">ANIMATION SETTINGS / REF CONTROL</div>
          <div className="mt-1 text-[9px] text-white/35">اختيار طريقة التشغيل لا يغيّر بيانات المباراة أو شاشة النقاط.</div>
        </div>

        <div className="flex rounded-full border border-white/10 bg-black/30 p-1">
          <button
            type="button"
            onClick={() => setMode('auto')}
            className={`rounded-full px-3 py-1.5 text-[10px] font-black transition-all ${mode === 'auto' ? 'bg-[#ffd866] text-black shadow-[0_0_18px_rgba(255,216,102,.3)]' : 'text-white/50'}`}
          >
            AUTO / تلقائي
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`rounded-full px-3 py-1.5 text-[10px] font-black transition-all ${mode === 'manual' ? 'bg-white/15 text-white' : 'text-white/50'}`}
          >
            MANUAL / يدوي
          </button>
        </div>
      </div>

      <div className="mb-3 rounded-xl border border-[#ffd866]/20 bg-[#ffd866]/5 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[9px] font-black tracking-widest text-[#ffd866]">CALL MODE</span>
          <span className="text-[9px] text-white/55">
            {mode === 'auto'
              ? 'AUTO: BLUE → wait referee → RED → wait referee → MATCHUP'
              : 'MANUAL: referee chooses each team/player separately'}
          </span>
          {autoActive && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'CANCEL_AUTO_CALL_SEQUENCE' })}
              className="ms-auto rounded-full border border-red-400/40 bg-red-500/10 px-3 py-1.5 text-[9px] font-black text-red-300"
            >
              <StopCircle size={12} className="inline me-1" /> STOP AUTO
            </button>
          )}
        </div>
      </div>

      <div className="mb-2 flex flex-wrap gap-2">
        <span className="self-center text-[10px] font-black text-white/45">NAME</span>
        {([['full','full name'],['initial','E. surname'],['large-initial','large initial'],['stacked','stacked']] as const).map(([value,label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFormat(value)}
            className="rounded-full border-2 px-3 py-1.5 text-[10px] font-black"
            style={{ borderColor: format === value ? '#ffd866' : 'rgba(255,255,255,.15)', color: format === value ? '#ffd866' : 'rgba(255,255,255,.65)' }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="self-center text-[10px] font-black text-white/45">REF CONTROL</span>

        {mode === 'auto' ? (
          <button
            type="button"
            onClick={() => dispatch({ type: state.teamMode === 'rotation' || state.teamMode === 'substitution' ? 'CALL_NEXT_ROUND_PLAYERS' : 'START_AUTO_CALL_SEQUENCE' })}
            disabled={busy || autoActive}
            className="rounded-full border-2 border-[#ffd866] bg-[#ffd866] px-4 py-1.5 text-[10px] font-black text-black disabled:opacity-30"
          >
            <PlayCircle size={12} className="inline me-1" /> START AUTO ANIMATION
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => callSelectedPlayer('chung')}
              disabled={busy}
              className="rounded-full bg-[hsl(var(--chung))] px-3 py-1.5 text-[10px] font-black text-black disabled:opacity-30"
            >
              call blue
            </button>
            <button
              type="button"
              onClick={() => callSelectedPlayer('hong')}
              disabled={busy || state.playerCallStatus?.chung !== 'ready'}
              className="rounded-full bg-[hsl(var(--hong))] px-3 py-1.5 text-[10px] font-black text-black disabled:opacity-30"
              title="Red player call unlocks only after Blue is confirmed READY"
            >
              call red next
            </button>
          </>
        )}

        <button
          type="button"
          onClick={confirm}
          disabled={!confirmEnabled}
          className="rounded-full border-2 border-[#39ff6a] px-3 py-1.5 text-[10px] font-black text-[#39ff6a] disabled:opacity-30"
          title="Confirm that the called team/player has arrived"
        >
          <ShieldCheck size={12} className="inline me-1" /> CONFIRM ARRIVAL
        </button>

        {busy && (state.callAnimation || state.singlePlayerCall || state.matchupAnimation || autoActive) && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'STOP_BROADCAST_ANIMATION' })}
            className="rounded-full border-2 border-red-500/60 bg-red-500/10 px-3 py-1.5 text-[10px] font-black text-red-300 transition hover:bg-red-500/20"
            title="Cancel the current call animation and return the public display to waiting"
          >
            <X size={12} className="inline me-1" /> CANCEL CALL / إلغاء الاستدعاء
          </button>
        )}

        {state.singlePlayerCall?.status === 'called' && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'RECALL_SINGLE_PLAYER_CALL', side: state.singlePlayerCall!.side })}
            disabled={busy}
            className="rounded-full border-2 border-white/20 px-3 py-1.5 text-[10px] font-black text-white/75 disabled:opacity-30"
          >
            <RotateCcw size={12} className="inline me-1" /> RECALL PLAYER
          </button>
        )}

        {active && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'RECALL_TEAM_CALL', side: active })}
            disabled={busy}
            className="rounded-full border-2 border-white/20 px-3 py-1.5 text-[10px] font-black text-white/75 disabled:opacity-30"
          >
            <RotateCcw size={12} className="inline me-1" /> RECALL TEAM
          </button>
        )}

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_CALL_CONTROL_WAITING' })}
          className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-black text-white/70"
        >
          waiting
        </button>

        {/* NEXT ON THE MATCH — manual toggle for the pre-call preview screen
            (NextOnMatchOverlay, public screen) showing the upcoming match's
            two athletes before the referee actually presses call. Wires up
            the existing SET_CALL_SCREEN action (already handled in the
            reducer, already rendered by PublicScoreboard) which previously
            had no button dispatching it. */}
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_CALL_SCREEN', active: !state.callScreenActive })}
          disabled={busy}
          className={`rounded-full border-2 px-3 py-1.5 text-[10px] font-black disabled:opacity-30 ${
            state.callScreenActive
              ? 'border-[#ffd866] bg-[#ffd866]/15 text-[#ffd866]'
              : 'border-white/20 text-white/75'
          }`}
          title="Show/hide the NEXT ON THE MATCH preview screen on the public display"
        >
          <MonitorPlay size={12} className="inline me-1" /> NEXT ON MATCH / الاستدعاء القادم
        </button>
      </div>

      <AudienceAnimationPreview state={state} />
    </section>
  );
}

function canCallPlayerSideFirst(state: MatchState, side: PlayerColor) {
  // BLUE (chung) is always the first player call. RED (hong) can only be
  // called after BLUE has been confirmed READY. Recall controls remain
  // independent and are not blocked by this first-call rule.
  if (side === 'chung') return true;
  return state.playerCallStatus?.chung === 'ready';
}

function SideBlock({
  side,
  state,
  dispatch,
  selected,
  onSelect,
}: {
  side: PlayerColor;
  state: MatchState;
  dispatch: React.Dispatch<any>;
  selected: CallPlayerSelection | null;
  onSelect: (entry: CallPlayerSelection | null) => void;
}) {
  const roster = React.useMemo(() => getRoster(state, side), [state, side]);
  const isRed = side === 'hong';
  const accent = isRed ? 'hsl(var(--hong))' : 'hsl(var(--chung))';
  const label = isRed ? 'الزاوية الحمراء — RED' : 'الزاوية الزرقاء — BLUE';
  const call = state.singlePlayerCall;
  const isThisSideActive = call?.side === side;
  const status = state.playerCallStatus?.[side] || (isThisSideActive ? call?.status : null);
  const busy = isAnimationBusy(state);

  const handleSelect = (name: string) => {
    const entry = roster.find((r) => r.name === name) || null;
    if (entry) onSelect(entry); else dispatch({ type: 'CLEAR_CALL_PLAYER_SELECTION', side });
  };

  const handleCall = () => {
    if (!selected || busy) return;
    dispatch({
      type: 'CALL_SINGLE_PLAYER',
      side,
      playerName: selected.name,
      playerPhoto: selected.photo,
      playerNumber: selected.playerNumber,
      seedNumber: selected.seedNumber,
      category: selected.category || state.weightCategory,
      teamName: selected.teamName,
      teamLogo: selected.teamLogo,
      clubName: selected.clubName,
      clubLogo: selected.clubLogo,
      country: selected.country || selected.nationality,
    });
  };

  return (
    <div
      className="rounded-xl border-2 p-3 flex flex-col gap-2"
      style={{ borderColor: `${accent}55`, background: `${accent}0d` }}
    >
      <div className="flex items-center justify-between">
        <span className="font-display font-black text-xs tracking-widest" style={{ color: accent }}>{label}</span>
        {status && (
          <span
            className="text-[10px] font-bold px-2 py-0.5 rounded-full"
            style={{
              color: status === 'ready' ? '#39ff6a' : accent,
              border: `1px solid ${status === 'ready' ? '#39ff6a' : accent}`,
            }}
          >
            {status === 'calling' ? 'CALLING…' : status === 'called' ? 'CALLED' : status === 'ready' ? '✓ READY' : 'WAITING'}
          </span>
        )}
      </div>

      <select
        className="w-full text-sm rounded-md px-2 py-1.5 bg-black/30 border border-white/15 text-foreground"
        value={selected?.name || ''}
        onChange={(e) => handleSelect(e.target.value)}
        disabled={busy && !isThisSideActive}
      >
        <option value="">— اختر اللاعب / Select player —</option>
        {roster.map((r, i) => (
          <option key={`${r.name}-${r.playerNumber ?? i}`} value={r.name}>
            {r.name}{r.playerNumber != null ? ` (#${r.playerNumber})` : ''}{r.rounds && r.rounds > 1 ? ` · R${r.rounds}` : ''}
          </option>
        ))}
      </select>

      <div className="flex items-center gap-2 flex-wrap">
        {!busy && <button
          disabled={!selected || !canCallPlayerSideFirst(state, side) || (side === 'chung' && state.playerCallStatus?.chung !== 'waiting' && state.playerCallStatus?.chung !== undefined)}
          onClick={handleCall}
          title={side === 'chung' ? 'Blue player always calls first' : 'Red player unlocks after Blue is confirmed READY'}
          className="flex-1 flex items-center justify-center gap-1.5 text-xs font-black rounded-full py-2 disabled:opacity-35 disabled:cursor-not-allowed transition-all min-w-[130px]"
          style={{ background: accent, color: '#0a0a0a' }}
        >
          <UserCheck size={14} /> {side === 'chung' ? 'CALL BLUE FIRST' : 'CALL RED NEXT'}
        </button>}

        {isThisSideActive && (state.playerCallStatus?.[side] === 'called' || state.playerCallStatus?.[side] === 'ready') && (
          <>
            <button
              title="Replay player call"
              disabled={isAnimationBusy(state)}
              onClick={() => dispatch({ type: 'REPLAY_SINGLE_PLAYER_CALL' })}
              className="flex items-center justify-center rounded-full py-2 px-2.5 border-2 border-white/20 text-white/80 disabled:opacity-30"
            >
              <RotateCcw size={14} />
            </button>
            <button
              title="Clear current single player call"
              onClick={() => dispatch({ type: 'CLEAR_SINGLE_PLAYER_CALL' })}
              className="flex items-center justify-center rounded-full py-2 px-2.5 border-2 border-white/20 text-white/60"
            >
              <X size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Human-readable status shown to the Main Referee for the current stop
// point in the flow — mirrors exactly what Public Display shows the
// audience (spec §10/§11), just with the control affordance added here.
function waitingForConfirmationInfo(state: MatchState): { label: string; onConfirm: () => any } | null {
  if (state.teamCallStatus?.hong === 'calling') {
    return { label: 'TEAM CALL — RED — WAITING FOR REFEREE CONFIRMATION', onConfirm: () => ({ type: 'COMPLETE_TEAM_CALL', side: 'hong' }) };
  }
  if (state.teamCallStatus?.chung === 'calling') {
    return { label: 'TEAM CALL — BLUE — WAITING FOR REFEREE CONFIRMATION', onConfirm: () => ({ type: 'COMPLETE_TEAM_CALL', side: 'chung' }) };
  }
  if (state.autoCallSequence?.active && state.autoCallSequence.stage === 'GREETING') {
    return {
      label: 'WAITING FOR GREETING — انتظار التحية — CONFIRM TO CALL PLAYERS',
      onConfirm: () => ({ type: 'COMPLETE_GREETING_WAIT' }),
    };
  }
  if (state.pendingRoundStartAfterCall && state.callAnimation?.phase === 'player') {
    const side = state.callAnimation.side;
    return {
      label: `PLAYER CALL — ${side === 'hong' ? 'RED' : 'BLUE'} — AWAITING / READY`,
      onConfirm: () => ({ type: 'CLEAR_CALL_ANIMATION' }),
    };
  }
  const activePlayerSide = state.singlePlayerCall?.side;
  if (activePlayerSide && state.playerCallStatus?.[activePlayerSide] === 'called') {
    return {
      label: `PLAYER CALL — ${activePlayerSide === 'hong' ? 'RED' : 'BLUE'} — WAITING FOR REFEREE CONFIRMATION`,
      onConfirm: () => ({ type: 'MARK_SINGLE_PLAYER_READY', side: activePlayerSide }),
    };
  }
  if (state.matchupAnimation?.status === 'showing' && state.playerCallStatus?.hong === 'ready' && state.playerCallStatus?.chung === 'ready') {
    return { label: 'MATCHUP — READY TO CONFIRM', onConfirm: () => ({ type: 'MARK_MATCHUP_READY' }) };
  }
  return null;
}

function AutoCallFlowControl({ state, dispatch }: Props) {
  const seq = state.autoCallSequence;
  const active = !!seq?.active;
  const waiting = waitingForConfirmationInfo(state);
  const busy = isAnimationBusy(state);
  const parEquipe = isParEquipeMatch(state);
  const callRedPlayer = () => { const p: any = state.selectedCallPlayers?.hong || state.hong?.player; if (!p?.name) return; dispatch({ type: 'CALL_SINGLE_PLAYER', side: 'hong', playerName: p.name, playerPhoto: p.photo || p.photoUrl, playerNumber: p.playerNumber, seedNumber: p.seedNumber, category: p.category || state.weightCategory, teamName: state.teamNames?.hong, teamLogo: state.teamLogos?.hong || p.teamLogo, clubName: state.clubNames?.hong || p.club, clubLogo: state.clubLogos?.hong || p.clubLogo, country: p.nationality || state.teamCountry?.hong }); };
  return (
    <section className="rounded-2xl border-2 p-3" style={{ borderColor: waiting ? '#39ff6a' : 'rgba(255,255,255,.12)', background: waiting ? 'rgba(57,255,106,.06)' : 'rgba(255,255,255,.02)' }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-[hsl(var(--gold))]" /><div><h3 className="font-display font-black text-sm tracking-wide">AUTOMATIC CALL CONTROL — التحكم التلقائي في الاستدعاء</h3><p className="text-[10px] text-muted-foreground">{parEquipe ? 'الحكم يختار متى يبدأ استدعاء الفرق ومتى يبدأ استدعاء اللاعبين. كل مرحلة تتوقف للتأكيد.' : 'BLUE → confirmation → RED → confirmation → MATCHUP. لا تبدأ المباراة تلقائيًا.'}</p></div></div>
        {active ? <button type="button" onClick={() => dispatch({ type: 'CANCEL_AUTO_CALL_SEQUENCE' })} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black border-2 border-red-500/40 text-red-400"><StopCircle size={14} /> STOP AUTO</button> : <div className="flex flex-wrap items-center gap-2">{parEquipe && <><button type="button" disabled={busy} onClick={() => dispatch({ type: 'START_TEAM_CALL_SEQUENCE' })} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-black text-black disabled:opacity-30" style={{ background: 'hsl(var(--gold))' }}><Users size={13} /> AUTO TEAM CALL</button><button type="button" disabled={busy} onClick={() => dispatch({ type: 'START_PLAYER_CALL_SEQUENCE' })} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-black text-black disabled:opacity-30" style={{ background: '#39ff6a' }}><UserCheck size={13} /> AUTO PLAYER CALL</button></>}<button type="button" disabled={busy} onClick={() => dispatch({ type: 'START_AUTO_CALL_SEQUENCE' })} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-black text-black disabled:opacity-30" style={{ background: parEquipe ? '#ff9f43' : 'hsl(var(--gold))' }}><PlayCircle size={13} /> FULL AUTO</button></div>}
      </div>
      {waiting && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border-2 border-[#39ff6a]/50 bg-[#39ff6a]/10 px-4 py-3 flex-wrap"><span className="font-display font-black text-xs tracking-wide text-[#39ff6a] animate-pulse">⏸ {waiting.label}</span><div className="flex items-center gap-2 flex-wrap">{state.teamCallStatus?.chung === 'called' && state.teamCallStatus?.hong !== 'called' && !busy && <button type="button" onClick={() => dispatch({ type: 'CALL_TEAM', side: 'hong' })} className="rounded-full border-2 border-[hsl(var(--hong))] px-3 py-2 text-[10px] font-black text-[hsl(var(--hong))]">CALL RED TEAM</button>}{state.playerCallStatus?.chung === 'ready' && state.playerCallStatus?.hong !== 'ready' && !busy && <button type="button" onClick={callRedPlayer} className="rounded-full border-2 border-[hsl(var(--hong))] px-3 py-2 text-[10px] font-black text-[hsl(var(--hong))]">CALL RED PLAYER</button>}<button type="button" onClick={() => dispatch(waiting.onConfirm())} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black text-black" style={{ background: '#39ff6a' }}><ShieldCheck size={14} /> CONFIRM</button></div></div>}
      {active && !waiting && <div className="mt-3 flex items-center justify-between gap-2 flex-wrap text-[10px] font-bold uppercase tracking-wider text-muted-foreground"><span>Sequence running — stage: {seq?.stage.replace('_', ' ')}</span>{seq?.mode && <span className="rounded-full border border-white/10 px-2 py-1">MODE: {seq.mode}</span>}</div>}
    </section>
  );
}

export default function MainRefereeCallPanel({ state, dispatch }: Props) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const matchup = state.matchupAnimation;
  const selectedHong = state.selectedCallPlayers?.hong || null;
  const selectedChung = state.selectedCallPlayers?.chung || null;
  const bothSelected = !!selectedHong?.name && !!selectedChung?.name;

  const waiting = waitingForConfirmationInfo(state);
  const parEquipe = isParEquipeMatch(state);

  // CALL / ANIMATION controls are available for BOTH competition modes:
  // normal 1v1 matches and Par Équipe. Team-specific controls remain hidden
  // for normal matches, while the single-player call animation is shared.

  return (
    <>
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => setControlsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/25 px-2.5 py-1.5 text-[10px] font-black tracking-wide text-white/80 transition hover:border-primary/50 hover:bg-primary/10"
          style={waiting ? { borderColor: '#39ff6a', color: '#39ff6a', background: 'rgba(57,255,106,.08)' } : undefined}
          aria-label="Open call and animation controls"
          title={parEquipe ? 'Par Équipe — CALL / ANIMATIONS' : '1v1 — CALL / ANIMATIONS'}
        >
          <Radio size={12} /> CALL / ANIMATIONS
          {waiting && <span className="h-1.5 w-1.5 rounded-full bg-[#39ff6a] animate-pulse" />}
        </button>
        {parEquipe && (
          <button
            type="button"
            onClick={() => setControlsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[hsl(var(--gold))]/45 bg-[hsl(var(--gold))]/10 px-2.5 py-1.5 text-[10px] font-black tracking-wide text-[hsl(var(--gold))] transition hover:bg-[hsl(var(--gold))]/20"
            title="Par Équipe — Team Call controls"
          >
            <Users size={12} /> TEAM CALL / استدعاء الفرق
          </button>
        )}
      </div>

      {controlsOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Call and animation controls">
          <div className="flex max-h-[92vh] w-[min(1100px,96vw)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#07090f] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <Radio size={15} className="text-primary" />
                <div>
                  <h3 className="font-display font-black text-sm tracking-wide">MAIN REFEREE — CALL / ANIMATIONS</h3>
                  <p className="text-[10px] text-muted-foreground">MAIN REFEREE ONLY · Public Display is output-only.{parEquipe ? ' Par Équipe team controls are enabled.' : ''}</p>
                </div>
              </div>
              <button type="button" onClick={() => setControlsOpen(false)} className="rounded-lg border border-white/10 p-2 text-white/70 hover:bg-white/10" aria-label="Close call controls">
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {parEquipe && <ParEquipeSaveMatch state={state} dispatch={dispatch} />}

              <div className="flex flex-col gap-3 animate-fade-in">
          <section className="rounded-xl border border-primary/20 bg-primary/5 p-3">
        <div className="mb-2 flex items-center gap-2">
          <RadioTower size={15} className="text-primary" />
          <div>
            <h4 className="font-display font-black text-xs tracking-wide">MASTER BROADCAST CONTROL</h4>
            <p className="text-[10px] text-muted-foreground">All audience/Broadcast controls are controlled from MAIN REFEREE only.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Start/Stop Broadcast now lives pinned in TopNav (always
              visible), not tucked inside this collapsible panel — see
              TopNav.tsx. Kept out of this section on purpose. */}
          <PublicDisplayControl />
          <button
            type="button"
            onClick={() => dispatch({ type: 'STOP_BROADCAST_ANIMATION' })}
            disabled={!isAnimationBusy(state)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-red-500/15 text-red-400 border border-red-500/30 disabled:opacity-30 disabled:cursor-not-allowed"
            title="Stop the active broadcast animation"
          >
            <Square size={12} /> STOP ANIMATION
          </button>
        </div>
      </section>

          {state.status === 'finished' ? (
            // This match already finished (result decided). The Team/Player
            // Call controls below read straight from state.chung/hong/
            // teamRoster/teamCallStatus — if we kept rendering them here
            // they'd still show that finished match's roster and its old
            // "TEAM CALLED"/"PLAYER CALLED" statuses until RESET is pressed,
            // which reads as leftover/old calls from a previous match.
            // Show a clear "match finished" stop instead of stale controls.
            <section className="rounded-xl border-2 border-[hsl(var(--gold))]/30 bg-[hsl(var(--gold))]/5 p-4 text-center">
              <p className="font-display font-black text-sm tracking-wide text-[hsl(var(--gold))]">
                MATCH FINISHED — انتهت المباراة
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Team/Player Call is disabled until a new match is started, so it never shows a previous match's roster or call status.
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET' })}
                className="mt-3 rounded-full px-4 py-2 text-xs font-black text-black"
                style={{ background: 'hsl(var(--gold))' }}
              >
                NEW MATCH — مباراة جديدة
              </button>
            </section>
          ) : (<>

          <AutoCallFlowControl state={state} dispatch={dispatch} />

      {parEquipe && <TeamCallSection state={state} dispatch={dispatch} />}
      <CallAnimationSettings state={state} dispatch={dispatch} />

      <section className="rounded-2xl border border-white/10 bg-black/20 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {state.teamMode === 'rotation' && (
            <button
              type="button"
              disabled={!!state.callAnimation || state.singlePlayerCall?.status === 'calling' || state.matchupAnimation?.status === 'showing'}
              onClick={() => dispatch({ type: 'CALL_NEXT_ROUND_PLAYERS' })}
              className="flex items-center gap-1.5 rounded-full border-2 border-primary px-3 py-1.5 text-[10px] font-black text-primary disabled:opacity-30"
              title="Call the players assigned to the upcoming round using the player-call animation"
            >
              <ArrowLeftRight size={13} /> CALL NEXT ROUND PLAYERS
            </button>
          )}
          {state.teamMode === 'substitution' && (state.status === 'fighting' || state.status === 'kyeshi') && (
            <>
              {canManuallyChangePlayer(state, 'chung') && (
                <button type="button" onClick={() => dispatch({ type: 'REQUEST_SUBSTITUTION', side: 'chung' })} disabled={!!state.pendingSubstitution} className="flex items-center gap-1.5 rounded-full border-2 border-[hsl(var(--chung))]/70 px-3 py-1.5 text-[10px] font-black text-[hsl(var(--chung))] disabled:opacity-30">
                  <ArrowLeftRight size={13} /> CHANGE BLUE
                </button>
              )}
              {canManuallyChangePlayer(state, 'hong') && (
                <button type="button" onClick={() => dispatch({ type: 'REQUEST_SUBSTITUTION', side: 'hong' })} disabled={!!state.pendingSubstitution} className="flex items-center gap-1.5 rounded-full border-2 border-[hsl(var(--hong))]/70 px-3 py-1.5 text-[10px] font-black text-[hsl(var(--hong))] disabled:opacity-30">
                  <ArrowLeftRight size={13} /> CHANGE RED
                </button>
              )}
            </>
          )}
          {!!state.callAnimation && (
            <button type="button" onClick={() => dispatch({ type: 'REPLAY_CALL_ANIMATION' })} className="flex items-center gap-1.5 rounded-full border-2 border-white/20 px-3 py-1.5 text-[10px] font-black text-white/80">
              <RotateCcw size={13} /> REPLAY
            </button>
          )}
          <button type="button" onClick={() => dispatch({ type: 'STOP_BROADCAST_ANIMATION' })} disabled={!isAnimationBusy(state)} className="flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[10px] font-black text-red-400 disabled:opacity-30">
            <Square size={12} /> STOP ANIMATION
          </button>
        </div>
      </section>

      {state.callAnimation?.phase !== 'team' && (<>
      <div className="h-px bg-white/10 my-1" />

      <section>
        <div className="mb-2 flex items-center gap-2">
          <UserCheck size={16} className="text-primary" />
          <h3 className="font-display font-black text-sm tracking-wide">PLAYER CALL — استدعاء لاعب واحد</h3>
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/20 p-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-white/45">AWAITING / RECALL</span>
          <button
            type="button"
            disabled={!selectedChung?.name || state.playerCallStatus?.chung === 'calling'}
            onClick={() => dispatch({
              type: state.pendingRoundStartAfterCall ? 'RECALL_ROUND_PLAYER_CALL' : 'RECALL_SINGLE_PLAYER_CALL',
              side: 'chung',
            })}
            className="rounded-full border-2 border-[hsl(var(--chung))]/70 bg-[hsl(var(--chung))]/10 px-3 py-1.5 text-[10px] font-black text-[hsl(var(--chung))] disabled:opacity-30"
          >
            RECALL BLUE
          </button>
          <button
            type="button"
            disabled={!selectedHong?.name || state.playerCallStatus?.hong === 'calling'}
            onClick={() => dispatch({
              type: state.pendingRoundStartAfterCall ? 'RECALL_ROUND_PLAYER_CALL' : 'RECALL_SINGLE_PLAYER_CALL',
              side: 'hong',
            })}
            className="rounded-full border-2 border-[hsl(var(--hong))]/70 bg-[hsl(var(--hong))]/10 px-3 py-1.5 text-[10px] font-black text-[hsl(var(--hong))] disabled:opacity-30"
          >
            RECALL RED
          </button>
          <button
            type="button"
            disabled={state.playerCallStatus?.chung !== 'called' || isAnimationBusy(state)}
            onClick={() => dispatch({ type: 'MARK_SINGLE_PLAYER_READY', side: 'chung' })}
            className="rounded-full border-2 border-[#39ff6a]/60 bg-[#39ff6a]/10 px-3 py-1.5 text-[10px] font-black text-[#39ff6a] disabled:opacity-30"
            title="Confirm Blue player ready"
          >
            READY BLUE
          </button>
          <button
            type="button"
            disabled={state.playerCallStatus?.hong !== 'called' || isAnimationBusy(state)}
            onClick={() => dispatch({ type: 'MARK_SINGLE_PLAYER_READY', side: 'hong' })}
            className="rounded-full border-2 border-[#39ff6a]/60 bg-[#39ff6a]/10 px-3 py-1.5 text-[10px] font-black text-[#39ff6a] disabled:opacity-30"
            title="Confirm Red player ready"
          >
            READY RED
          </button>
          {state.playerCallStatus?.chung === 'ready' && state.playerCallStatus?.hong !== 'ready' && !isAnimationBusy(state) && <button type="button" onClick={() => callSelectedPlayer('hong')} className="rounded-full border-2 border-[hsl(var(--hong))] bg-[hsl(var(--hong))]/10 px-3 py-1.5 text-[10px] font-black text-[hsl(var(--hong))]">CALL RED NEXT</button>}
          {selectedChung?.name && <span className="text-[9px] text-white/45">BLUE: {state.playerCallStatus?.chung || 'waiting'}</span>}
          {selectedHong?.name && <span className="text-[9px] text-white/45">RED: {state.playerCallStatus?.hong || 'waiting'}</span>}
        </div>
        

        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border-2 border-[hsl(var(--chung))]/40 bg-[hsl(var(--chung))]/5 px-3 py-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[hsl(var(--chung))]/60 px-2 py-1 text-[9px] font-black text-[hsl(var(--chung))]">1ST CALL</span>
            <span className="text-[10px] font-black text-white/75">BLUE / الأزرق يبدأ دائمًا</span>
          </div>
          {!isAnimationBusy(state) && (state.playerCallStatus?.chung || 'waiting') === 'waiting' && selectedChung?.name && (
            <button
              type="button"
              onClick={() => dispatch({
                type: 'CALL_SINGLE_PLAYER', side: 'chung',
                playerName: selectedChung.name, playerPhoto: selectedChung.photo,
                playerNumber: selectedChung.playerNumber, seedNumber: selectedChung.seedNumber,
                category: selectedChung.category || state.weightCategory, teamName: selectedChung.teamName,
                teamLogo: selectedChung.teamLogo, clubName: selectedChung.clubName,
                clubLogo: selectedChung.clubLogo, country: selectedChung.country || selectedChung.nationality,
              })}
              className="rounded-full px-4 py-2 text-[10px] font-black text-black"
              style={{ background: 'hsl(var(--chung))' }}
            >
              CALL BLUE FIRST
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <SideBlock
            side="chung"
            state={state}
            dispatch={dispatch}
            selected={selectedChung}
            onSelect={(entry) => entry && dispatch({ type: 'SELECT_CALL_PLAYER', side: 'chung', player: entry })}
          />
          <SideBlock
            side="hong"
            state={state}
            dispatch={dispatch}
            selected={selectedHong}
            onSelect={(entry) => entry && dispatch({ type: 'SELECT_CALL_PLAYER', side: 'hong', player: entry })}
          />
        </div>
      </section>

      <div className="h-px bg-white/10 my-1" />

      {state.singlePlayerCall?.status !== 'calling' && (
      <section className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Swords size={16} className="text-[hsl(var(--warning))]" />
          <div>
            <span className="font-display font-black text-sm tracking-wide">MATCHUP</span>
            <div className="text-[10px] text-muted-foreground">
              {bothSelected ? 'Selected Red vs Blue players' : 'Select both players first'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!bothSelected || isAnimationBusy(state)}
            onClick={() => dispatch({ type: 'SHOW_MATCHUP' })}
            className="flex items-center gap-1.5 text-xs font-black rounded-full py-2 px-4 disabled:opacity-35 disabled:cursor-not-allowed"
            style={{ background: 'hsl(var(--warning))', color: '#0a0a0a' }}
          >
            <Swords size={14} /> SHOW MATCHUP
          </button>

          {matchup?.status === 'ready' && (
            <button
              disabled
              className="rounded-full border-2 border-[#39ff6a]/50 px-3 py-2 text-xs font-black text-[#39ff6a]"
            >
              ✓ MATCH READY
            </button>
          )}

          {matchup?.status === 'ready' && (
            <button
              onClick={() => dispatch({ type: 'REPLAY_MATCHUP' })}
              className="flex items-center justify-center rounded-full py-2 px-2.5 border-2 border-white/20 text-white/80"
              title="Replay matchup"
            >
              <RotateCcw size={14} />
            </button>
          )}

          {matchup && (
            <button
              onClick={() => dispatch({ type: 'CLEAR_MATCHUP' })}
              className="flex items-center justify-center rounded-full py-2 px-2.5 border-2 border-white/20 text-white/60"
              title="Clear matchup"
            >
              <X size={14} />
            </button>
          )}
        </div>
          </section>
      )}
      </>)}
          </>)}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
