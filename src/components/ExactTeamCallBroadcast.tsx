import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Circle, Globe, Hourglass, MapPin, Radio, Shield, Swords, Users, Volume2, VolumeX, Trophy, Star, Flag as FlagIcon } from 'lucide-react';
import type { MatchState, CallAnimation, CallDisplayConfig, PlayerColor } from '@/types/tkd';
import { DEFAULT_CALL_DISPLAY_CONFIG } from '@/types/tkd';
import type { NameFormat } from '@/lib/playerName';
import { nameFormatLabels, formatPlayerName } from '@/lib/playerName';
import FlagImage from './FlagImage';
import trophyUrl from '@/assets/trophy-wab-tkd-transparent.png';
import appIconUrl from '@/assets/app-icon.png';
import splashUrl from '@/assets/splash-banner.png';

type Props = { state: MatchState; callAnim: CallAnimation; cc?: CallDisplayConfig };
type VisualState = 'waiting' | 'blue' | 'red' | 'confirm' | 'ready';

type TeamView = {
  side: PlayerColor;
  name: string;
  club: string;
  cornerClub: string;
  country?: string;
  crest?: string;
  coach?: string;
  rank?: string;
  points?: string;
  players: Array<{ name: string; nationality?: string; playerNumber?: number; seedNumber?: number; category?: string; weight?: string; rank?: string; photo?: string; roundScores?: unknown[]; rounds?: number }>;
};

function getTeam(state: MatchState, side: PlayerColor, callAnim: CallAnimation): TeamView {
  const p = state[side].player;
  const roster = state.teamRoster?.[side] || [];
  const players = roster.length ? roster.map((r, i) => ({
    name: r.name,
    nationality: r.nationality,
    playerNumber: r.playerNumber ?? i + 1,
    seedNumber: r.seedNumber,
    category: state.weightCategory || p.category,
    weight: state.weightCategory || p.category,
    rank: undefined,
    photo: r.photo,
    roundScores: r.roundScores,
  })) : p?.name ? [{ name: p.name, nationality: p.nationality, playerNumber: p.playerNumber, seedNumber: p.seedNumber, category: state.weightCategory || p.category, weight: state.weightCategory || p.category, rank: undefined, photo: p.photoUrl || p.photo }] : [];
  return {
    side,
    name: state.teamNames?.[side] || callAnim.teamName || (side === 'hong' ? 'RED TEAM' : 'BLUE TEAM'),
    club: state.clubNames?.[side] || callAnim.clubName || p.club || '',
    cornerClub: side === 'hong' ? 'HONG / RED CORNER' : 'CHUNG / BLUE CORNER',
    country: state.teamCountry?.[side] || callAnim.teamCountry || p.nationality,
    crest: state.teamLogos?.[side] || callAnim.teamLogo || p.teamLogo,
    coach: state.coachNames?.[side],
    rank: undefined,
    points: side === 'chung' ? String(state.chung.totalScore ?? 0) : String(state.hong.totalScore ?? 0),
    players,
  };
}

function Name({ value, format }: { value: string; format: NameFormat }) {
  const parts = value.trim().split(/\s+/); const first = parts[0] || ''; const rest = parts.slice(1).join(' ');
  if (format === 'large-initial') return <span className="ptext ptext-large"><span className="pinitial">{first[0]?.toUpperCase()}</span><span className="pdot">.</span><span className="psurname">{rest}</span></span>;
  if (format === 'stacked') return <span className="ptext ptext-stacked"><span className="pfirst">{first}</span><span className="psurname">{rest}</span></span>;
  return <span className="ptext">{formatPlayerName(value, format)}</span>;
}

function TeamPanel({ team, visual, nameFormat, showRoster }: { team: TeamView; visual: VisualState; nameFormat: NameFormat; showRoster: boolean }) {
  const isRed = team.side === 'hong';
  const isCalling = visual === team.side;
  const isReady = visual === 'ready';
  const isAwaiting = visual === 'confirm';
  const otherCalling = (visual === 'red' || visual === 'blue') && !isCalling;
  const cls = ['team-panel', isRed ? 'red' : 'blue', isCalling ? 'active' : '', isReady ? 'ready' : '', isAwaiting ? 'awaiting' : '', otherCalling ? 'dimmed' : ''].filter(Boolean).join(' ');
  const code = (team.country || '').toLowerCase();
  return <section className={cls}>
    <div className="energy" />
    <header className="team-head">
      <div className="crest">{team.crest ? <img src={team.crest} alt="" /> : <div className="crest-fallback">{isRed ? 'RED' : 'BLUE'}</div>}</div>
      <div className="team-title">
        <h2 className="team-name">{team.name}</h2>
        <div className="country">{code && <FlagImage code={code} size={80} className="flag-img" />}<span>{team.country || '—'}</span></div>
        <div className="stat-card">
          <div className="stat-row"><Users size={11}/><span>COACH</span><span>{team.coach || '—'}</span></div>
          <div className="stat-row accent"><Trophy size={11}/><span>TEAM RANK</span><span>{team.rank || '—'}</span></div>
          <div className="stat-row"><Star size={11}/><span>POINTS</span><span>{team.points || '0'}</span></div>
        </div>
      </div>
    </header>
    <div className="formed">FORMED CORNER · <b>{team.cornerClub}</b></div>
    {showRoster && <div className="roster">
      <div className="roster-head"><span>#</span><span>ATHLETE</span><span>CATEGORY</span><span>WEIGHT</span><span>SEED</span><span>RANK</span><span>RDS</span><span>ST</span></div>
      {team.players.map((p, i) => <div className="player-row" key={`${p.name}-${i}`}>
        <span className="pnum">{p.playerNumber ?? i + 1}</span>
        <span className="pname"><span className="pphoto">{p.photo ? <img src={p.photo} alt=""/> : <b>{p.name.split(/\s+/).slice(0,2).map(x => x[0]).join('').toUpperCase()}</b>}</span>{p.nationality && <FlagImage code={p.nationality} size={40} className="pflag"/>}<Name value={p.name} format={nameFormat}/></span>
        <span className="pcat">{p.category || '—'}</span><span className="pweight">{p.weight || '—'}</span><span className="pseed">{p.seedNumber != null ? `SEED ${p.seedNumber}` : '—'}</span><span className="prank">{p.rank || '—'}</span><span className={`pstatus${isReady ? ' ok' : ''}`}>{isReady ? <Check size={12}/> : <Circle size={8}/>}</span>
      </div>)}
    </div>}
    <div className="team-status"><b><Shield size={11}/> {team.players.length} ATHLETES</b><span>{isReady ? 'VERIFIED' : isAwaiting ? 'AWAITING CONFIRMATION' : isCalling ? `CALLING ${isRed ? 'RED' : 'BLUE'} TEAM` : 'AWAITING CALL'}</span></div>
    <div className="club-banner">{team.crest ? <img src={team.crest} alt=""/> : <FlagIcon size={13}/>} {team.club}<FlagIcon size={13}/></div>
    <div className={`status-banner${isReady ? ' ready' : isAwaiting ? ' awaiting' : isCalling ? ' lit' : ''}`}>{isReady ? <><Check size={15}/> TEAM READY</> : isAwaiting ? <><Hourglass size={14}/> AWAITING CONFIRMATION</> : isCalling ? <><Users size={15}/> CALLING {isRed ? 'RED' : 'BLUE'} TEAM</> : <><Circle size={12}/> STAND BY</>}</div>
  </section>;
}

function Center({ visual, state }: { visual: VisualState; state: MatchState }) {
  const title = visual === 'confirm' ? 'AWAITING CONFIRMATION' : visual === 'ready' ? 'ALL TEAMS READY' : visual === 'blue' ? 'CALLING BLUE TEAM' : visual === 'red' ? 'CALLING RED TEAM' : 'WAITING FOR TEAMS';
  return <section className={`center-match${visual === 'red' ? ' calling-red' : visual === 'blue' ? ' calling-blue' : visual === 'confirm' ? ' awaiting' : visual === 'ready' ? ' all-ready' : ''}`}>
    <div className="corner-chips"><div className={`chip red ${visual === 'red' ? 'on' : visual === 'blue' ? 'off' : ''}`}>RED<br/>CORNER</div><div className={`chip blue ${visual === 'blue' ? 'on' : visual === 'red' ? 'off' : ''}`}>BLUE<br/>CORNER</div></div>
    <div className={`match-number hero ${visual}`}><span className="mn-label">MATCH</span><span className="mn-value">{state.matchNumber || '—'}</span></div>
    <div className="clock"><div className="label">MATCH TIME</div><div className="time">{state.timeRemaining != null ? `${Math.floor(state.timeRemaining/60)}:${String(state.timeRemaining%60).padStart(2,'0')}` : '2:00'}</div><div className="round">ROUND {state.currentRound || 1}</div></div>
    <div className={`call-card ${visual}`}><div className="call-title"><Radio size={19}/><span className="stack">{title}</span></div><p>{visual === 'confirm' ? 'Both corners have been called. Only the Main Referee can confirm and continue.' : 'Official team call broadcast.'}</p><button type="button" disabled><Users size={13}/> {visual === 'confirm' ? 'AWAITING CONFIRMATION' : 'MAIN REFEREE CONTROL'}</button></div>
    <div className="rounds">{Array.from({length: Math.max(1, 4)}).map((_,i)=><button key={i} type="button" className={i+1 === state.currentRound ? 'selected' : ''}>{i+1}</button>)}</div>
    <div className={`center-trophy hero ${visual}`}><span className="trophy-lights"/><span className="trophy-beam"/><img src={trophyUrl} alt="WAB-TKD championship trophy"/></div>
    <div className="previous"><div className="ptitle">PREVIOUS MATCH</div><div className="score"><span className="tag red">RED</span><span className="val">{state.hong.totalScore || 0}</span><span className="dash">—</span><span className="val">{state.chung.totalScore || 0}</span><span className="tag blue">BLUE</span></div></div>
  </section>;
}

export default function ExactTeamCallBroadcast({ state, callAnim, cc = DEFAULT_CALL_DISPLAY_CONFIG }: Props) {
  const [visual, setVisual] = useState<VisualState>(callAnim.side);
  const [nameFormat, setNameFormat] = useState<NameFormat>(cc.nameFormat || 'full');
  const [sound, setSound] = useState(true);
  useEffect(() => setNameFormat(cc.nameFormat || 'full'), [cc.nameFormat]);
  useEffect(() => {
    setVisual(callAnim.side);
    const t = window.setTimeout(() => setVisual('confirm'), 6000);
    return () => window.clearTimeout(t);
  }, [callAnim.ts, callAnim.side]);
  const red = useMemo(() => getTeam(state, 'hong', callAnim), [state, callAnim]);
  const blue = useMemo(() => getTeam(state, 'chung', callAnim), [state, callAnim]);
  const competition = state.competitionName || 'PARIS KEEP CHAMPIONSHIP';
  return <div className="exact-team-call">
    <div className="arena-bg"><div className="photo" style={{backgroundImage:`url(${splashUrl})`}}/><div className="side-glow red"/><div className="side-glow blue"/><div className="grid"/><div className="vignette"/></div>
    <main className="broadcast">
      <header className="bx-header"><div className="brand"><div className="brand-mark"><img src={appIconUrl} alt="WAB-TKD application" /></div><div className="brand-copy">PARIS KEEP<strong>CHAMPIONSHIP</strong></div></div><div className="title-block"><h1>{competition}</h1><div className="stars">★ ★ ★</div><div className="sub">INTERNATIONAL TAEKWONDO</div><div className="matchline"><span className="blue-t">{blue.club}</span> <span className="vs-t">VS</span> <span className="red-t">{red.club}</span></div></div><div className="language"><Globe size={13}/><b>{'English'}</b></div></header>
      <div className="top-status"><div className={`pending red${visual==='red'?' lit':''}${visual==='confirm'?' awaiting':''}${visual==='ready'?' done':''}`}><Circle size={11}/><span>RED CORNER<b>{visual==='confirm'?'AWAITING CONFIRMATION':visual==='red'?'CALLING NOW':'PENDING'}</b></span></div><div className={`status-headline${visual==='confirm'?' awaiting':''}`}>{visual==='confirm'?'BOTH TEAMS CALLED — AWAITING OFFICIAL CONFIRMATION':visual==='red'?'RED CORNER CALLED TO THE COMPETITION AREA':'BLUE CORNER CALLED TO THE COMPETITION AREA'}</div><div className={`pending blue${visual==='blue'?' lit':''}${visual==='confirm'?' awaiting':''}`}><Circle size={11}/><span>BLUE CORNER<b>{visual==='confirm'?'AWAITING CONFIRMATION':visual==='blue'?'CALLING NOW':'PENDING'}</b></span></div></div>
      <div className="dashboard"><TeamPanel team={red} visual={visual} nameFormat={nameFormat} showRoster={state.teamCallShowPlayers !== false}/><Center visual={visual} state={state}/><TeamPanel team={blue} visual={visual} nameFormat={nameFormat} showRoster={state.teamCallShowPlayers !== false}/></div>
      <footer className="bx-footer"><div className="cell"><Swords size={15}/><span className="txt"><span className="k">MATCH TYPE</span><span className="v">TEAM CALL</span></span></div><div className="cell"><Shield size={15}/><span className="txt"><span className="k">CATEGORY</span><span className="v">{state.weightCategory || '—'}</span></span></div>{state.matNumber ? <div className="cell"><Circle size={15}/><span className="txt"><span className="k">MAT</span><span className="v">{String(state.matNumber).padStart(2, '0')}</span></span></div> : null}<div className="cell"><MapPin size={15}/><span className="txt"><span className="k">VENUE</span><span className="v">{state.eventLocation || '—'}</span></span></div><div className="cell"><Calendar size={15}/><span className="txt"><span className="k">DATE</span><span className="v">{state.eventDate || '—'}</span></span></div><div className="cell"><Radio size={15}/><span className="txt"><span className="k">REFEREE SYSTEM</span><span className="v green">CONNECTED</span></span></div><div className="seal"><Users size={15}/></div></footer>
      <div className="controls"><span>NAME</span>{(Object.keys(nameFormatLabels) as NameFormat[]).map(f=><button key={f} type="button" className={nameFormat===f?'on':''} onClick={()=>setNameFormat(f)}>{nameFormatLabels[f]}</button>)}<span>REF CONTROL</span><span className="on">waiting</span><span className={visual==='blue'?'on':''}>call blue</span><span className={visual==='red'?'on':''}>call red</span><span className={visual==='confirm'?'on':''}>awaiting</span><button type="button" className={sound?'on':''} onClick={()=>setSound(v=>!v)}>{sound?<Volume2 size={11}/>:<VolumeX size={11}/>}</button></div>
    </main>
  </div>;
}
