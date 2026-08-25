import React, { useEffect, useMemo, useState } from 'react';
import FlagImage from './FlagImage';
import medalUrl from '@/assets/medal.png';

type PlayerColor = 'chung' | 'hong';

interface WinnerAnimationProps {
  active: boolean;
  matchKey: string;
  winner: PlayerColor;
  loser: PlayerColor;
  winnerName: string;
  loserName?: string;
  winnerScore: number;
  loserScore: number;
  victoryReason?: string;
  medalImage?: string;
  nationality?: string;
  club?: string;
  photoUrl?: string;
  disabled?: boolean;
}

const REASON_LABELS: Record<string, string> = {
  KO: 'KO', ai: 'REFEREE DECISION', SUP: 'SUP', PTF: 'POINTS', PTG: 'POINTS',
};

function useCountUp(value: number, duration = 800, delay = 250) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0; let start = 0;
    const t = window.setTimeout(() => {
      start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setN(Math.round(value * eased));
        if (progress < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { window.clearTimeout(t); cancelAnimationFrame(raf); };
  }, [value, duration, delay]);
  return n;
}

function ScoreBox({ value, blue, winner }: { value: number; blue: boolean; winner: boolean }) {
  const count = useCountUp(value, 800, 500);
  return <div className="wa-scorebox" style={{
    background: blue ? 'linear-gradient(135deg,#0758a8,#1598ff)' : 'linear-gradient(135deg,#8b1111,#ff3030)',
    boxShadow: winner ? (blue ? '0 0 30px rgba(20,150,255,.55)' : '0 0 30px rgba(255,45,45,.55)') : 'none'
  }}><span>{count}</span></div>;
}

function WinnerBanner({ blueScore, redScore, winner }: { blueScore: number; redScore: number; winner: PlayerColor }) {
  return <div className="wa-banner wa-rise">
    <div className="wa-winner-title">WINNER</div>
    <ScoreBox value={blueScore} blue winner={winner === 'chung'} />
    <ScoreBox value={redScore} blue={false} winner={winner === 'hong'} />
  </div>;
}

export default function WinnerAnimation({
  active, matchKey, winner, winnerName, winnerScore, loserScore, victoryReason,
  medalImage, nationality, club, photoUrl, disabled,
}: WinnerAnimationProps) {
  const [playing, setPlaying] = useState(false);
  const [stage, setStage] = useState(0);
  const reason = victoryReason ? (REASON_LABELS[victoryReason] || victoryReason.toUpperCase()) : '';
  const medal = medalImage || medalUrl;
  const confetti = useMemo(() => Array.from({ length: 110 }, (_, i) => ({
    id: i, left: Math.random() * 100, delay: Math.random() * .8, duration: 2.8 + Math.random() * 2,
    size: 5 + Math.random() * 8, color: ['#ffd15a','#f5f5f5','#49a8ff','#ff4d4d','#d7a52f'][i % 5], rot: Math.random() * 360,
  })), [matchKey]);

  useEffect(() => {
    if (!active || disabled) { setPlaying(false); return; }
    setStage(0); setPlaying(true);
    const timers = [
      window.setTimeout(() => setStage(1), 80),
      window.setTimeout(() => setStage(2), 520),
      window.setTimeout(() => setStage(3), 900),
      window.setTimeout(() => setStage(4), 1450),
      window.setTimeout(() => setPlaying(false), 5600),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [active, disabled, matchKey]);

  if (!playing) return null;
  const isBlue = winner === 'chung';
  const winnerAccent = isBlue ? '#168fff' : '#ff3030';

  return <div className="wa-root">
    <style>{`
      .wa-root{position:fixed;inset:0;z-index:970;overflow:hidden;background:#080b13;color:#eef1f8;font-family:Arial,Helvetica,sans-serif;pointer-events:none}
      .wa-root:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 35%,rgba(255,194,54,.16),transparent 60%),radial-gradient(ellipse at 12% 50%,rgba(20,143,255,.18),transparent 44%),radial-gradient(ellipse at 88% 50%,rgba(255,45,45,.18),transparent 44%);animation:waLight 3.5s ease-in-out infinite alternate}
      .wa-root:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,8,16,.55),rgba(5,8,16,.22) 48%,rgba(5,8,16,.82));pointer-events:none}
      .wa-frame{position:relative;z-index:2;width:min(94vw,1760px);height:92vh;margin:4vh auto;display:grid;grid-template-rows:auto 1fr auto;gap:14px}
      .wa-head{display:grid;grid-template-columns:1fr 2fr 1fr;align-items:start;gap:16px}
      .wa-brand{font-weight:900;font-style:italic;font-size:clamp(20px,2.6vw,46px);color:#f2f4f9;text-shadow:0 3px 12px #000}
      .wa-brand-line{height:3px;margin-top:5px;background:linear-gradient(90deg,#ff3030,#ffd15a,transparent)}
      .wa-center{text-align:center}.wa-cat{font-size:clamp(11px,1vw,18px);font-weight:800;letter-spacing:.22em;text-transform:uppercase;opacity:.9}.wa-stage{margin-top:3px;color:#ffd15a;font-size:clamp(10px,1vw,16px);font-weight:800;letter-spacing:.28em;text-transform:uppercase}.wa-match{margin-top:3px;font-size:clamp(28px,4vw,70px);font-weight:950;font-style:italic;text-transform:uppercase;color:#eef1f8;text-shadow:0 4px 16px #000}.wa-sidebrand{justify-self:end;text-align:center;border:1px solid rgba(255,209,90,.5);padding:8px 14px;background:rgba(10,14,25,.72);font-weight:900;color:#ffd15a}
      .wa-main{display:grid;grid-template-columns:minmax(210px,27%) minmax(0,1fr) minmax(210px,20%);gap:16px;min-height:0}
      .wa-portrait{position:relative;overflow:hidden;border:2px solid rgba(255,209,90,.7);background:rgba(10,14,25,.75);box-shadow:inset 0 0 55px rgba(255,209,90,.15),0 0 35px rgba(20,143,255,.18)}.wa-portrait img{width:100%;height:100%;object-fit:cover;object-position:top}.wa-portrait:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 45%,rgba(5,8,16,.9));pointer-events:none}.wa-portrait-info{position:absolute;z-index:2;left:0;right:0;bottom:0;text-align:center;padding:40px 14px 16px}.wa-champion{font-size:11px;letter-spacing:.4em;text-transform:uppercase;color:#ffd15a;font-weight:900}.wa-name{font-size:clamp(22px,2.8vw,52px);font-weight:950;font-style:italic;text-transform:uppercase;line-height:.95;margin-top:4px}.wa-sub{font-size:clamp(9px,1vw,14px);letter-spacing:.18em;text-transform:uppercase;opacity:.72;margin-top:6px}
      .wa-centercol{display:flex;flex-direction:column;justify-content:center;gap:14px;min-width:0}.wa-banner{display:grid;grid-template-columns:minmax(0,1fr) 110px 110px;gap:8px;align-items:stretch}.wa-winner-title{display:flex;align-items:center;justify-content:center;padding:10px;background:linear-gradient(135deg,#ffe58b,#b88722);color:#16120a;font-size:clamp(30px,4vw,68px);font-weight:950;font-style:italic;box-shadow:0 0 25px rgba(255,209,90,.25)}.wa-scorebox{display:flex;align-items:center;justify-content:center;padding:8px;clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%)}.wa-scorebox span{font-size:clamp(34px,5vw,74px);font-weight:950;font-style:italic;text-shadow:0 3px 8px #000}
      .wa-competitor{position:relative;display:flex;align-items:center;gap:18px;padding:14px 20px;border:1px solid ${winnerAccent};background:${isBlue ? 'linear-gradient(135deg,#0a4e8e,#0c77d2)' : 'linear-gradient(135deg,#7f1111,#c92222)'};box-shadow:0 0 26px ${isBlue ? 'rgba(20,143,255,.35)' : 'rgba(255,48,48,.35)'};overflow:hidden}.wa-flag{width:clamp(54px,6vw,110px);height:clamp(36px,4vw,74px);object-fit:cover;border-radius:3px;box-shadow:0 4px 14px rgba(0,0,0,.55)}.wa-comp-name{font-size:clamp(25px,3.6vw,68px);font-weight:950;font-style:italic;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wa-club{font-size:clamp(9px,1vw,18px);letter-spacing:.16em;text-transform:uppercase;color:#ffd15a;font-weight:800;margin-top:4px}.wa-rounds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.wa-round{padding:10px;border:1px solid rgba(255,209,90,.45);background:rgba(10,14,25,.76);text-align:center;box-shadow:inset 0 0 25px rgba(255,209,90,.06)}.wa-round small{display:block;font-size:10px;letter-spacing:.22em;text-transform:uppercase;opacity:.8}.wa-round strong{display:block;margin-top:5px;font-size:clamp(20px,2.4vw,42px);font-weight:950;font-style:italic}
      .wa-info{align-self:center;padding:12px;background:rgba(10,14,25,.76);border:1px solid rgba(255,209,90,.45);box-shadow:inset 0 0 25px rgba(255,209,90,.05)}.wa-info h3{text-align:center;color:#ffd15a;font-size:13px;letter-spacing:.24em;text-transform:uppercase;margin:0 0 8px}.wa-info-row{display:flex;justify-content:space-between;gap:12px;padding:7px 8px;font-size:11px;border-radius:2px}.wa-info-row:nth-child(odd){background:rgba(255,255,255,.04)}.wa-bottom{text-align:center;border:1px solid rgba(255,209,90,.65);background:rgba(10,14,25,.8);color:#ffd15a;padding:5px 28px;font-weight:950;letter-spacing:.12em;justify-self:center}
      .wa-medal{position:absolute;left:-4%;top:-7%;width:25vw;max-width:420px;min-width:220px;z-index:4;opacity:0;filter:drop-shadow(0 18px 30px rgba(0,0,0,.72)) drop-shadow(0 0 30px rgba(255,190,55,.6));transform-origin:center}.wa-medal.on{animation:waMedal 1s cubic-bezier(.2,.9,.25,1.1) forwards}.wa-medal img{width:100%;display:block}.wa-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 20%,rgba(255,210,90,.5),transparent 55%);opacity:0;z-index:5}.wa-flash.on{animation:waFlash 1.4s ease-out forwards}.wa-confetti{position:absolute;inset:0;z-index:6;overflow:hidden}.wa-confetti-piece{position:absolute;top:-5%;opacity:.95;animation:waFall linear forwards}.wa-rise{animation:waRise .65s cubic-bezier(.2,.7,.25,1) both}
      @keyframes waMedal{0%{opacity:0;transform:scale(.25) rotate(-35deg)}60%{opacity:1;transform:scale(1.12) rotate(8deg)}100%{opacity:1;transform:scale(1) rotate(0)}}@keyframes waFlash{0%{opacity:0}15%{opacity:1}100%{opacity:0}}@keyframes waFall{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(115vh) rotate(720deg)}}@keyframes waRise{0%{opacity:0;transform:translateY(30px) scale(.97)}100%{opacity:1;transform:translateY(0) scale(1)}}@keyframes waLight{0%{transform:scale(1);filter:brightness(.95)}100%{transform:scale(1.04);filter:brightness(1.12)}}
      @media(max-width:1100px){.wa-main{grid-template-columns:1fr}.wa-portrait,.wa-info{display:none}.wa-head{grid-template-columns:1fr}.wa-sidebrand{display:none}.wa-frame{height:94vh;margin:3vh auto}.wa-banner{grid-template-columns:minmax(0,1fr) 80px 80px}}
    `}</style>

    <div className="wa-frame">
      <header className="wa-head">
        <div><div className="wa-brand">WAB-TKD</div><div className="wa-brand-line"/><div style={{fontSize:9,letterSpacing:'.14em',fontWeight:800,marginTop:5,opacity:.75}}>WORLD ASSOCIATION OF<br/>BUDO - TAEKWONDO</div></div>
        <div className="wa-center"><div className="wa-cat">INDIVIDUAL MATCH</div><div className="wa-stage">MATCH RESULT</div><div className="wa-match">WINNER REVEAL</div></div>
        <div className="wa-sidebrand">WAB-TKD<br/><small style={{color:'#eef1f8',opacity:.7}}>WORLD ASSOCIATION</small></div>
      </header>

      <main className="wa-main">
        <div className="wa-portrait wa-rise" style={{animationDelay:'120ms'}}>
          {photoUrl ? <img src={photoUrl} alt=""/> : <div style={{height:'100%',display:'grid',placeItems:'center',fontSize:60,fontWeight:950,color:winnerAccent}}>{winnerName.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()}</div>}
          <div className="wa-portrait-info"><div className="wa-champion">Champion</div><div className="wa-name">{winnerName}</div><div className="wa-sub">{nationality || ''}{nationality && club ? ' · ' : ''}{club || ''}</div></div>
        </div>

        <div className="wa-centercol">
          <WinnerBanner blueScore={isBlue ? winnerScore : loserScore} redScore={isBlue ? loserScore : winnerScore} winner={winner}/>
          <div className="wa-competitor wa-rise" style={{animationDelay:'250ms'}}>
            {nationality && <FlagImage code={nationality} size={160} className="wa-flag"/>}
            <div style={{minWidth:0}}><div className="wa-comp-name">{winnerName}</div><div className="wa-club">{club || ''}</div></div>
          </div>
          <div className="wa-rounds">
            <div className="wa-round wa-rise" style={{animationDelay:'350ms'}}><small>Final Score</small><strong>{winnerScore} - {loserScore}</strong></div>
            <div className="wa-round wa-rise" style={{animationDelay:'480ms'}}><small>Winner</small><strong style={{color:winnerAccent}}>{winner === 'chung' ? 'BLUE' : 'RED'}</strong></div>
            <div className="wa-round wa-rise" style={{animationDelay:'610ms'}}><small>Method</small><strong>{reason || 'WIN'}</strong></div>
          </div>
        </div>

        <aside className="wa-info wa-rise" style={{animationDelay:'250ms'}}>
          <h3>Match Info</h3><div className="wa-info-row"><span>Result</span><b>FINISHED</b></div><div className="wa-info-row"><span>Winner</span><b>{winner === 'chung' ? 'BLUE' : 'RED'}</b></div><div className="wa-info-row"><span>Score</span><b>{winnerScore} - {loserScore}</b></div><div className="wa-info-row"><span>Reason</span><b>{reason || 'WIN'}</b></div>
        </aside>
      </main>

      <div className="wa-bottom">WAB-TKD · INDIVIDUAL MATCH RESULT</div>
    </div>

    <div className={`wa-medal ${stage >= 1 ? 'on' : ''}`}><img src={medal} alt="WAB-TKD championship gold medal"/></div>
    {stage >= 4 && <div className="wa-confetti"><div className="wa-flash on"/>{confetti.map(c=><span key={c.id} className="wa-confetti-piece" style={{left:`${c.left}vw`,background:c.color,width:c.size,height:c.size*.6,transform:`rotate(${c.rot}deg)`,animationDuration:`${c.duration}s`,animationDelay:`${c.delay}s`,borderRadius:c.id%2?'2px':'50%'}}/>)}</div>}
  </div>;
}
