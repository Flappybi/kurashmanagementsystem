import { useId } from 'react';
import type { Athlete, Match } from '../context/TournamentContext';

interface Props {
  rounds: { name: string; matches: Match[] }[];
  champion?: Athlete | null;
  eventName: string;
  location: string;
  date: string;
  category: string;
}

const cardWidth = 250;
const cardHeight = 122;
const columnStep = 318;
const rowStep = 158;
const shorten = (text: string, length: number) => text.length > length ? text.slice(0, length - 1) + '…' : text;

export function EliminationBracket({ rounds, champion, eventName, location, date, category }: Props) {
  const clipPrefix = useId().replace(/:/g, '');
  const positions = new Map<string, { x: number; y: number }>();
  const openingCount = Math.max(1, rounds[0]?.matches.length ?? 0);
  const height = 84 + openingCount * rowStep;
  const width = 32 + rounds.length * columnStep + cardWidth;
  rounds.forEach((round, roundIndex) => round.matches.forEach((match, index) => {
    const sources = match.sourceMatchIds?.map(id => positions.get(id)).filter((p): p is { x: number; y: number } => Boolean(p));
    const y = sources?.length === 2
      ? (sources[0].y + sources[1].y) / 2
      : 70 + (index + 0.5) * (openingCount * rowStep / round.matches.length);
    positions.set(match.id, { x: 16 + roundIndex * columnStep, y });
  }));
  const finalMatch = rounds.at(-1)?.matches[0];
  const championY = finalMatch ? positions.get(finalMatch.id)!.y : height / 2;
  const championX = 16 + rounds.length * columnStep;

  return <section className="elimination-board">
    <header className="elimination-heading">
      <div><span className="elimination-eyebrow">BAGAN ELIMINASI</span><h2>{eventName}</h2><p>{location} · {date}</p></div>
      <div className="elimination-category">{category.replace(/-/g, ' ')}</div>
    </header>
    <div className="elimination-scroll" tabIndex={0} role="region" aria-label="Bagan eliminasi, geser horizontal untuk melihat babak berikutnya">
      <svg className="elimination-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Bagan eliminasi ${category}`}>
        <title>{`Bagan eliminasi ${category}: ${rounds.map(r => r.name).join(', ')}`}</title>
        {/* Connectors stay inside the gap between columns, behind every card. */}
        {rounds.slice(1).flatMap((round, roundIndex) => round.matches.flatMap((match, index) => {
          const target = positions.get(match.id)!;
          const previous = rounds[roundIndex].matches;
          const sources = match.sourceMatchIds ?? previous.slice(index * 2, index * 2 + 2).map(m => m.id);
          return sources.map(id => {
            const source = positions.get(id);
            if (!source) return null;
            const elbow = source.x + cardWidth + (target.x - source.x - cardWidth) / 2;
            return <path key={`${id}-${match.id}`} d={`M ${source.x + cardWidth} ${source.y} H ${elbow} V ${target.y} H ${target.x}`} fill="none" stroke="#b4c2d4" strokeWidth={2} strokeLinejoin="round" />;
          });
        }))}
        {finalMatch && <path d={`M ${positions.get(finalMatch.id)!.x + cardWidth} ${championY} H ${championX}`} stroke="#d7b45d" strokeWidth={2} />}
        {rounds.map((round, roundIndex) => <g key={round.name}>
          <text x={16 + roundIndex * columnStep} y={29} fontSize={14} fontWeight={700} fill="#334155">{round.name}</text>
          <text x={16 + roundIndex * columnStep} y={49} fontSize={11} fill="#64748b">{round.matches.length} pertandingan</text>
          {round.matches.map(match => {
            const { x, y } = positions.get(match.id)!;
            const top = y - cardHeight / 2;
            const status = match.isBye ? 'BYE' : match.status === 'finished' ? 'SELESAI' : match.status === 'live' ? 'LIVE' : 'MENUNGGU';
            return <g key={match.id}>
              <rect x={x} y={top + 3} width={cardWidth} height={cardHeight} rx={10} fill="#e2e8f0" opacity={0.45} />
              <rect x={x} y={top} width={cardWidth} height={cardHeight} rx={10} fill="white" stroke={match.status === 'live' ? '#3b82f6' : '#dce3ed'} strokeWidth={match.status === 'live' ? 2 : 1} />
              <text x={x + 14} y={top + 21} fontSize={10} fontWeight={700} fill="#64748b">#{match.matchNumber}{match.tatami ? ` · TATAMI ${match.tatami}` : ''}</text>
              <text x={x + cardWidth - 13} y={top + 21} textAnchor="end" fontSize={9} fontWeight={700} fill={match.status === 'live' ? '#2563eb' : match.status === 'finished' ? '#15803d' : '#64748b'}>{status}</text>
              {(['blue', 'green'] as const).map((side, sideIndex) => {
                const athlete = match[side];
                const rowY = top + 31 + sideIndex * 44;
                const winner = Boolean(athlete && match.winner === side && match.status === 'finished');
                const name = athlete?.name ?? (match.isBye ? 'BYE' : 'Menunggu atlet');
                const clipId = `${clipPrefix}-${roundIndex}-${round.matches.indexOf(match)}-${side}`;
                return <g key={side}>
                  <title>{`${name}${athlete?.club ? ` — ${athlete.club}` : ''}${winner ? ' (Pemenang)' : ''}`}</title>
                  <rect x={x + 1} y={rowY} width={cardWidth - 2} height={43} fill={winner ? '#eef9f1' : '#ffffff'} />
                  <rect x={x + 9} y={rowY + 9} width={4} height={26} rx={2} fill={side === 'blue' ? '#2563eb' : '#16a34a'} opacity={athlete ? 1 : 0.35} />
                  <defs><clipPath id={clipId}><rect x={x + 22} y={rowY + 3} width={174} height={38} /></clipPath></defs>
                  <g clipPath={`url(#${clipId})`}>
                    <text x={x + 22} y={rowY + 19} fontSize={13} fontWeight={athlete ? 600 : 400} fill={athlete ? '#0f172a' : '#94a3b8'}>{shorten(name, 23)}</text>
                    <text x={x + 22} y={rowY + 35} fontSize={10} fill="#64748b">{shorten(athlete?.club || (match.isBye ? 'Lolos otomatis' : 'Dari babak sebelumnya'), 31)}</text>
                  </g>
                  {match.scores && athlete && <text x={x + 222} y={rowY + 24} textAnchor="end" fontSize={13} fontWeight={700} fill="#334155">{match.scores[side]}</text>}
                  {winner && <path d={`M ${x + 230} ${rowY + 21} l 4 4 l 7 -8`} fill="none" stroke="#15803d" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
                </g>;
              })}
              <line x1={x + 14} x2={x + cardWidth - 14} y1={top + 75} y2={top + 75} stroke="#edf1f5" />
            </g>;
          })}
        </g>)}
        <text x={championX} y={29} fontSize={14} fontWeight={700} fill="#967018">Juara</text>
        <g>
          <title>{champion ? `${champion.name} — ${champion.club}` : 'Menunggu hasil final'}</title>
          <rect x={championX} y={championY - 74} width={cardWidth} height={148} rx={14} fill="#fffbeb" stroke="#e8cd88" />
          <svg x={championX + 105} y={championY - 54} width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="#b88920" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M8 3h8v5a4 4 0 0 1-8 0V3ZM8 4H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4M12 12v5m-4 4h8m-6-4h4v4h-4z" /></svg>
          <text x={championX + cardWidth / 2} y={championY + 4} textAnchor="middle" fontSize={10} fontWeight={700} letterSpacing={2} fill="#967018">JUARA 1</text>
          <defs><clipPath id={`${clipPrefix}-champion`}><rect x={championX + 14} y={championY + 10} width={cardWidth - 28} height={48} /></clipPath></defs>
          <g clipPath={`url(#${clipPrefix}-champion)`}>
            <text x={championX + cardWidth / 2} y={championY + 29} textAnchor="middle" fontSize={16} fontWeight={700} fill="#5f4715">{shorten(champion?.name ?? 'Menunggu juara', 22)}</text>
            <text x={championX + cardWidth / 2} y={championY + 49} textAnchor="middle" fontSize={11} fill="#967018">{shorten(champion?.club || 'Hasil pertandingan final', 31)}</text>
          </g>
        </g>
      </svg>
    </div>
    <footer className="elimination-legend"><span><i style={{ background: '#2563eb' }} />Biru</span><span><i style={{ background: '#16a34a' }} />Hijau</span><span><b style={{ color: '#15803d' }}>✓</b> Pemenang</span><span>BYE · Lolos otomatis</span><span className="elimination-hint">Geser untuk melihat seluruh bagan →</span></footer>
    <style>{`
      .elimination-board { border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #f8fafc; font-family: Arial, sans-serif; }
      .elimination-heading { padding: 24px 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px; background: white; border-bottom: 1px solid #e2e8f0; flex-wrap: wrap; }
      .elimination-eyebrow { color: #64748b; font-size: 10px; font-weight: 700; letter-spacing: 2px; }
      .elimination-heading h2 { font-size: 23px; font-weight: 700; color: #0f172a; margin: 6px 0; }
      .elimination-heading p { font-size: 12px; color: #64748b; margin: 0; }
      .elimination-category { padding: 10px 16px; border-radius: 8px; background: #eff6ff; color: #1e40af; font-size: 13px; font-weight: 700; }
      .elimination-scroll { overflow-x: auto; padding: 20px 12px 8px; }
      .elimination-scroll:focus-visible { outline: 2px solid #2563eb; outline-offset: -2px; }
      .elimination-svg { display: block; margin: 0 auto; max-width: none; }
      .elimination-legend { padding: 16px 28px; display: flex; flex-wrap: wrap; gap: 18px; border-top: 1px solid #e2e8f0; color: #64748b; background: white; font-size: 11px; }
      .elimination-legend span { display: flex; align-items: center; gap: 6px; }
      .elimination-legend i { width: 8px; height: 8px; border-radius: 50%; }
      .elimination-hint { margin-left: auto; }
      @media print { .elimination-board { border-radius: 0; background: white; break-inside: avoid; } .elimination-scroll { overflow: visible; padding: 10px 0; } .elimination-svg { width: 100%; height: auto; } .elimination-heading { padding: 12px; } .elimination-hint { display: none !important; } }
    `}</style>
  </section>;
}
