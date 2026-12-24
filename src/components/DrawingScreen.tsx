import { generateDrawing, getCategoryWinners, groupRankings } from '../lib/tournament';
import { MedalResults } from './MedalResults';
import { EliminationBracket } from './EliminationBracket';
import { useState, useEffect, useRef } from 'react';
import { useTournament, Match } from '../context/TournamentContext';
import { ArrowLeft, Shuffle, RefreshCw, Trash2, AlertTriangle, Download } from 'lucide-react';

interface DrawingScreenProps {
  eventId: string;
  category: string;
  onNavigate: (screen: 'category-view' | 'drawing-validation', eventId?: string, category?: string) => void;
}


export function DrawingScreen({ eventId, category, onNavigate }: DrawingScreenProps) {
  const { getEvent, getAthletesByCategory, getDrawing, updateDrawing, deleteDrawing, disqualifyMatch } = useTournament();
  const event = getEvent(eventId);
  const athletes = getAthletesByCategory(eventId, category);
  const existingDrawing = getDrawing(eventId, category);

  const drawing = existingDrawing?.matches.length ? existingDrawing : null;
  const [separateClubs, setSeparateClubs] = useState(true);
  const [autoAssignColors, setAutoAssignColors] = useState(true);
  const [disqualificationNotice, setDisqualificationNotice] = useState('');
  const bracketRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (existingDrawing) {
      setSeparateClubs(existingDrawing.separateClubs);
      setAutoAssignColors(existingDrawing.autoAssignColors);
    }
  }, [existingDrawing]);

  if (!event) {
    return <div className="p-8">Event not found</div>;
  }

  const athleteCount = athletes.length;

  const handleGenerateDrawing = () => {
    if (athletes.length < 2) {
      alert('At least 2 athletes are required to generate a drawing');
      return;
    }

    if (drawing && !window.confirm(`Regenerate drawing kelas ini? Semua pasangan, skor, dan hasil pertandingan kelas ini akan dihapus. ${athletes.length} atlet tetap tersimpan.`)) return;
    const newDrawing = generateDrawing(eventId, category, athletes, separateClubs, autoAssignColors, event.tatamiCount);

    try {
      updateDrawing(eventId, category, newDrawing);
      if (newDrawing.warnings.length > 0) onNavigate('drawing-validation', eventId, category);
    } catch (e) { alert(e instanceof Error ? e.message : 'Drawing gagal disimpan.'); }
  };

  const handleReset = () => {
    if (window.confirm('Reset/hapus drawing kelas ini? Semua pasangan, skor, dan hasil pertandingan kelas ini akan dihapus. Data atlet tetap tersimpan.')) {
      try {
        deleteDrawing(eventId, category);
      } catch (e) { alert(e instanceof Error ? e.message : 'Drawing gagal direset.'); }
    }
  };

  const handleDownloadBracket = () => {
    window.print();
  };

  const handleDisqualification = (match: Match, side: 'blue' | 'green') => {
    const athlete = match[side];
    const opponent = match[side === 'blue' ? 'green' : 'blue'];
    if (!athlete || !opponent) return;
    if (!window.confirm(`Diskualifikasi ${athlete.name} karena berat badan melebihi batas? ${opponent.name} akan dinyatakan menang${drawing?.system === 'elimination' ? ' dan maju ke babak berikutnya' : ''}.`)) return;
    try {
      disqualifyMatch(match.id, side);
      setDisqualificationNotice(`${athlete.name} didiskualifikasi. ${opponent.name} dinyatakan menang dan bagan diperbarui.`);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Diskualifikasi gagal dicatat.');
    }
  };

  // Build bracket structure for traditional paper-style layout
  const buildBracketStructure = () => {
    if (!drawing || drawing.system !== 'elimination') return null;

    const rounds: { name: string; matches: Match[] }[] = [];
    const uniqueRounds = Array.from(new Set(drawing.matches.map((m) => m.round)));
    
    uniqueRounds.forEach((roundName) => {
      rounds.push({
        name: roundName,
        matches: drawing.matches.filter((m) => m.round === roundName),
      });
    });

    // Calculate bracket size
    const bracketSize = Math.pow(2, rounds.length);
    
    return { rounds, bracketSize };
  };

  const bracketData = buildBracketStructure();
  const rankings = drawing?.system === 'round-robin' ? groupRankings(drawing) : [];
  const drawingAthletes = drawing ? [...new Map(drawing.matches.flatMap(m => [m.blue, m.green]).filter((a): a is NonNullable<typeof a> => Boolean(a)).map(a => [a.id, a])).values()] : athletes;

  return (
    <div className="km-page km-drawing max-w-[1600px] mx-auto p-8 print:p-4">
      <div className="bg-white rounded-lg shadow-lg p-8 print:shadow-none print:p-0">
        <div className="flex items-center gap-4 mb-8 print:hidden">
          <button
            onClick={() => onNavigate('category-view', eventId)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div>
            <h1 className="text-gray-800">Drawing</h1>
            <p className="text-gray-600">{event.name} • {category.replace(/-/g, ' ')}</p>
          </div>
        </div>

        <div className="mb-8 p-4 bg-blue-50 rounded-lg print:hidden">
          <div className="flex justify-between items-center">
            <div>
              <span className="text-gray-700">Athletes registered: </span>
              <span className="text-blue-600">{athleteCount}</span>
            </div>
            <div>
              <span className="text-gray-700">System: </span>
              <span className="text-blue-600">
                {(drawing?.system ?? (athleteCount === 2 || athleteCount >= 6 ? 'elimination' : 'round-robin')) === 'round-robin' ? 'Round Robin' : 'Single Elimination'}
              </span>
            </div>
          </div>
        </div>

        <p className="mb-6 text-gray-600">2 atlet: langsung final. 3–5 atlet: round robin. 6 atlet ke atas: kalah langsung gugur. Jika pemisahan klub aktif, atlet dari klub yang sama ditempatkan di sisi bagan atas dan bawah agar sebisa mungkin baru bertemu di final. Dua atlet yang kalah di semifinal mendapat perunggu tanpa laga tambahan. Round robin: peringkat 3 dan 4 mendapat perunggu jika tersedia.</p>

        {!drawing && (
          <div className="mb-8 p-6 border border-gray-200 rounded-lg print:hidden">
            <h3 className="text-gray-700 mb-4">Drawing Rules</h3>
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={separateClubs}
                  onChange={(e) => setSeparateClubs(e.target.checked)}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-gray-700">
                  Automatically separate athletes from the same club
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAssignColors}
                  onChange={(e) => setAutoAssignColors(e.target.checked)}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-gray-700">
                  Automatically assign match colors (Blue / Green)
                </span>
              </label>
            </div>
          </div>
        )}

        <div className="km-drawing-actions mb-8 flex gap-4 print:hidden">
          {!drawing ? (
            <button
              onClick={handleGenerateDrawing}
              disabled={athleteCount < 2}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Shuffle className="w-5 h-5" />
              Generate Drawing
            </button>
          ) : (
            <>
              <button
                onClick={handleGenerateDrawing}
                className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <RefreshCw className="w-5 h-5" />
                Regenerate
              </button>
              <button
                onClick={handleDownloadBracket}
                className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              >
                <Download className="w-5 h-5" />
                {drawing.system === 'elimination' ? 'Download Bracket' : 'Download Round Robin Sheet'}
              </button>
              <button
                onClick={handleReset}
                className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="w-5 h-5" />
                Reset Drawing
              </button>
            </>
          )}
        </div>

        {disqualificationNotice && <p role="status" className="mb-4 p-3 bg-blue-50 text-blue-800 rounded-lg print:hidden">{disqualificationNotice}</p>}

        {drawing && drawing.matches.some(match => match.status === 'pending' && !match.isBye && match.blue && match.green) && <section className="mb-8 border rounded-lg p-4 print:hidden">
          <h2 className="text-lg font-semibold mb-2">Diskualifikasi</h2>
          <p className="text-sm text-gray-600 mb-3">Pilih atlet pada laga yang belum dimulai. Lawannya akan dinyatakan menang.</p>
          <div className="space-y-2">
            {drawing.matches.filter(match => match.status === 'pending' && !match.isBye && match.blue && match.green).map(match => <div key={match.id} className="flex flex-wrap items-center gap-2 border-b last:border-0 py-2">
              <div className="mr-auto min-w-64 text-sm text-gray-700">
                <div className="font-medium">{match.round}</div>
                <div className="text-gray-600">Kategori: {match.blue!.ageCategory} {match.blue!.gender}</div>
                <div className="text-gray-600">Kelas berat: {match.blue!.weightClass} kg</div>
                <div className="text-gray-600">Biru: {match.blue!.name} · {match.blue!.club || 'Klub belum diisi'}</div>
                <div className="text-gray-600">Hijau: {match.green!.name} · {match.green!.club || 'Klub belum diisi'}</div>
              </div>
              <button onClick={() => handleDisqualification(match, 'blue')} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-lg">Diskualifikasi {match.blue!.name}</button>
              <button onClick={() => handleDisqualification(match, 'green')} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-lg">Diskualifikasi {match.green!.name}</button>
            </div>)}
          </div>
        </section>}

        {drawing && drawing.matches.length > 0 && (
          <div>
            {drawing.warnings.length > 0 && (
              <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg print:hidden">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-5 h-5 text-yellow-600" />
                  <span className="text-yellow-800">Warnings Detected</span>
                </div>
                <ul className="list-disc list-inside text-yellow-700 space-y-1">
                  {drawing.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            {drawing.system === 'round-robin' ? (
              <div>
                {/* Official Round Robin Header */}
                <div className="mb-8 pb-4 border-b-2 border-black text-center">
                  <h2 className="mb-1 uppercase tracking-wide">ROUND ROBIN TABLE</h2>
                  <div className="text-gray-800 mb-1">{event.name}</div>
                  <div className="text-gray-700">{event.location} • {event.date}</div>
                  <div className="mt-2">
                    <strong className="uppercase">{category.replace(/-/g, ' ')}</strong>
                  </div>
                </div>

                {/* Traditional Round Robin Grid Table */}
                <div className="overflow-x-auto mb-8">
                  <table className="w-full border-collapse border-2 border-black">
                    <thead>
                      <tr className="bg-gray-100 print:bg-white">
                        <th className="border border-black px-3 py-2 text-center" style={{ width: '50px' }}>NO</th>
                        <th className="border border-black px-3 py-2 text-left" style={{ width: '200px' }}>NAME</th>
                        <th className="border border-black px-3 py-2 text-left" style={{ width: '180px' }}>CONTINGENT / CLUB</th>
                        {drawingAthletes.map((_, index) => (
                          <th key={index} className="border border-black px-3 py-2 text-center" style={{ width: '40px' }}>
                            {index + 1}
                          </th>
                        ))}
                        <th className="border border-black px-3 py-2 text-center" style={{ width: '40px' }}>M</th>
                        <th className="border border-black px-3 py-2 text-center" style={{ width: '40px' }}>K</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drawingAthletes.map((athlete, rowIndex) => (
                        <tr key={rowIndex}>
                          <td className="border border-black px-3 py-2 text-center">
                            {rowIndex + 1}
                          </td>
                          <td className="border border-black px-3 py-2">
                            {athlete.name}
                          </td>
                          <td className="border border-black px-3 py-2">
                            {athlete.club}
                          </td>
                          {drawingAthletes.map((opponent, colIndex) => {
                            const match = drawing.matches.find(m => [m.blue?.id, m.green?.id].includes(athlete.id) && [m.blue?.id, m.green?.id].includes(opponent.id));
                            const blueRow = match?.blue?.id === athlete.id;
                            const result = match?.status === 'finished' ? match.scores ? `${blueRow ? match.scores.blue : match.scores.green}–${blueRow ? match.scores.green : match.scores.blue}` : match.winner === 'draw' ? 'Seri' : match.winner === (blueRow ? 'blue' : 'green') ? 'Menang' : 'Kalah' : '—';
                            if (rowIndex === colIndex) {
                              // Diagonal - athlete vs themselves
                              return (
                                <td
                                  key={colIndex}
                                  className="border border-black bg-black print:bg-black"
                                  style={{ width: '40px', height: '40px' }}
                                ></td>
                              );
                            } else if (rowIndex < colIndex) {
                              // Upper triangle - active match cells
                              return (
                                <td
                                  key={colIndex}
                                  className="border border-black bg-white"
                                  style={{ width: '40px', height: '40px' }}
                                >{result}</td>
                              );
                            } else {
                              // Lower triangle - inactive (duplicate)
                              return (
                                <td
                                  key={colIndex}
                                  className="border border-black bg-gray-200 print:bg-gray-200"
                                  style={{ width: '40px', height: '40px' }}
                                ></td>
                              );
                            }
                          })}
                          <td className="border border-black px-3 py-2 text-center bg-white">{rankings.find(r => r.athlete.id === athlete.id)?.wins ?? 0}</td>
                          <td className="border border-black px-3 py-2 text-center bg-white">{rankings.find(r => r.athlete.id === athlete.id)?.totalScore ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Legend for table */}
                <div className="mb-8 text-sm text-gray-700">
                  <div className="flex gap-8">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-black border border-black"></div>
                      <span>N/A (Same athlete)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-white border border-black"></div>
                      <span>Match result cell</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span><strong>M</strong> = Matches Won</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span><strong>K</strong> = Classification / Points</span>
                    </div>
                  </div>
                </div>

                {/* Match Order Section */}
                <div className="border-t-2 border-black pt-6">
                  <h3 className="mb-4 uppercase tracking-wide text-center">Match Order / Urutan Pertandingan</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-2">
                    {drawing.matches.map((match) => (
                      <div key={match.id} className="flex items-center gap-2">
                        <span className="text-gray-800 w-16">
                          {drawingAthletes.findIndex(a => a.id === match.blue?.id) + 1} – {drawingAthletes.findIndex(a => a.id === match.green?.id) + 1}
                        </span>
                        <span className="text-gray-600">=</span>
                        <div className="flex-1 border-b border-gray-400" style={{ minWidth: '60px' }}>{match.status === 'finished' ? match.winner === 'draw' ? 'Seri' : match.winner ? match[match.winner]?.name : '—' : match.round}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div ref={bracketRef}>
                {bracketData && <EliminationBracket
                  rounds={bracketData.rounds}
                  champion={getCategoryWinners(drawing).gold}
                  eventName={event.name}
                  location={event.location}
                  date={event.date}
                  category={category}
                />}
              </div>
            )}
          </div>
        )}

        {drawing && <MedalResults winners={[getCategoryWinners(drawing)]} />}

        {drawing?.system === 'round-robin' && <div className="mt-6 overflow-x-auto">
          <h2 className="mb-3">Klasemen Round Robin</h2>
          <p className="text-sm text-gray-600 mb-3">Menang 3 poin, seri 1 poin. Poin sama: rata-rata waktu kemenangan tercepat di atas. Waktu sama: Khalol, lalu Yonbosh, lalu Chala dari laga yang dimenangkan. Jika semuanya sama, gunakan selisih skor. Klasemen sementara sampai semua laga selesai.</p>
          {rankings.some(r => r.wins > 0 && (r.winTimesRecorded !== r.wins || r.winningScoresRecorded !== r.wins)) && <p className="text-sm text-amber-800 mb-3">Ada hasil dengan waktu atau jenis skor kemenangan belum lengkap. Waktu yang tidak tercatat tidak dianggap 0 detik; jenis skor tidak ditebak dari skor angka.</p>}
          <table className="w-full border-collapse"><thead><tr>{['Peringkat', 'Atlet', 'Menang', 'Kalah', 'Seri', 'Poin', 'Rata-rata waktu menang', 'Khalol', 'Yonbosh', 'Chala', 'Selisih skor'].map(label => <th key={label} className="border p-2 text-left">{label}</th>)}</tr></thead>
            <tbody>{rankings.map(r => <tr key={r.athlete.id}>
              <td className="border p-2">{r.rank}</td><td className="border p-2">{r.athlete.name}</td>
              <td className="border p-2">{r.wins}</td><td className="border p-2">{r.losses}</td><td className="border p-2">{r.draws}</td><td className="border p-2">{r.totalScore}</td>
              <td className="border p-2">{r.averageWinTime === null ? (r.wins ? 'Belum tercatat' : '—') : (r.averageWinTime / 1000).toFixed(3) + ' dtk'}</td>
              {(['khalol', 'yonbosh', 'chala'] as const).map(type => <td key={type} className="border p-2">{r.winningScoresRecorded === r.wins ? r.winningScores[type] : 'Belum lengkap'}</td>)}
              <td className="border p-2">{r.pointDifference}</td>
            </tr>)}</tbody>
          </table>
        </div>}

        {!drawing && athleteCount >= 2 && (
          <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-300 rounded-lg">
            Click "Generate Drawing" to create the match pairings
          </div>
        )}

        {athleteCount < 2 && (
          <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-300 rounded-lg">
            At least 2 athletes are required to generate a drawing
          </div>
        )}
      </div>

      {/* Print Styles */}
      <style>{`
        @media print {
          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          @page {
            size: landscape;
            margin: 1cm;
          }
          .print\\:hidden {
            display: none !important;
          }
          .bracket-svg text {
            font-family: Arial, sans-serif;
          }
        }
        
        .bracket-svg text {
          font-family: Arial, sans-serif;
          font-size: 11px;
        }
        
        .bracket-paper {
          background: white;
          font-family: Arial, sans-serif;
        }
      `}</style>
    </div>
  );
}
