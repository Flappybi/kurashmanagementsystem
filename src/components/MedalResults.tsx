import type { Athlete, CategoryWinners, Gender } from '../context/TournamentContext';

type RankedAthlete = { place: number; athlete: Athlete };
const standardAges = ['Cadet', 'Junior', 'Senior'] as const;
const genderOrder: Gender[] = ['Male', 'Female'];
const genderLabel: Record<Gender, string> = { Male: 'Putra', Female: 'Putri' };

function weightOrder(value: string) {
  const number = Number.parseFloat(value.replace('+', ''));
  return Number.isFinite(number) ? number : Number.MAX_SAFE_INTEGER;
}

function rankings(winner: CategoryWinners): RankedAthlete[] {
  return [
    { place: 1, athlete: winner.gold! },
    { place: 2, athlete: winner.silver! },
    { place: 3, athlete: winner.bronze! },
    { place: 3, athlete: winner.bronze2! },
  ].filter((row): row is RankedAthlete => Boolean(row.athlete));
}

function WeightClassTable({ winner }: { winner: CategoryWinners }) {
  const champion = winner.gold!;
  const rows = rankings(winner);
  return <section className="km-result-class">
    <h4>{champion.weightClass} kg</h4>
    <table>
      <thead><tr><th>Peringkat</th><th>Nama atlet</th><th>Klub</th></tr></thead>
      <tbody>{rows.map(({ place, athlete }) => <tr key={`${place}:${athlete.id}`}>
        <td>{place}.</td><td>{athlete.name}</td><td>{athlete.club}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}

export function MedalResults({ winners }: { winners: CategoryWinners[] }) {
  const completed = winners.filter(winner => winner.gold);
  const customAges = [...new Set(completed.map(winner => winner.gold!.ageCategory))]
    .filter(age => !standardAges.includes(age as typeof standardAges[number]));
  const ages = [...standardAges, ...customAges];
  return <section className="km-medals km-final-results mt-8 bg-white border rounded-lg p-6">
    <header className="km-results-heading">
      <div><p>HASIL AKHIR</p><h2>Daftar Juara</h2></div>
      <span>Hasil per kelas berat</span>
    </header>
    {!completed.length && <p className="text-gray-600">Juara ditampilkan setelah final atau seluruh pertandingan round robin selesai.</p>}
    {ages.map(age => {
      const ageWinners = completed.filter(winner => winner.gold?.ageCategory === age);
      if (!ageWinners.length) return null;
      return <section key={age} className="km-age-results">
        <h3>{age}</h3>
        {genderOrder.map(gender => {
          const genderWinners = ageWinners.filter(winner => winner.gold?.gender === gender)
            .sort((a, b) => weightOrder(a.gold!.weightClass) - weightOrder(b.gold!.weightClass)
              || a.gold!.weightClass.localeCompare(b.gold!.weightClass));
          if (!genderWinners.length) return null;
          return <div key={gender} className="km-gender-results">
            <h4>{genderLabel[gender]}</h4>
            <div className="km-result-grid">{genderWinners.map(winner => <WeightClassTable key={winner.category} winner={winner} />)}</div>
          </div>;
        })}
      </section>;
    })}
  </section>;
}
