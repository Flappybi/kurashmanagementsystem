import { useTournament } from '../context/TournamentContext';
import { useState } from 'react';
import { ArrowLeft, Users, ArrowRight, Settings, Trash2 } from 'lucide-react';

interface CategoryViewProps {
  eventId: string;
  onNavigate: (screen: 'home' | 'athlete-registration' | 'drawing' | 'contest-order' | 'set-weight-classes', eventId?: string, category?: string) => void;
}

export function CategoryView({ eventId, onNavigate }: CategoryViewProps) {
  const { getEvent, getAthletesByCategory, getDrawing, deleteWeightClass } = useTournament();
  const event = getEvent(eventId);
  const [error, setError] = useState('');

  if (!event) {
    return <div className="p-8">Event not found</div>;
  }

  // Build all possible categories based on event configuration
  const categories: Array<{ key: string; group: string; weight: string; label: string; athleteCount: number; hasDrawing: boolean }> = [];

  event.ageCategories.forEach((age) => {
    event.genders.forEach((gender) => {
      const weightClasses = event.weightClasses[`${age}-${gender}`] || [];
      weightClasses.forEach((weight) => {
        const categoryKey = `${age}-${gender}-${weight}`;
        const athletes = getAthletesByCategory(eventId, categoryKey);
        const drawing = getDrawing(eventId, categoryKey);
        categories.push({
          key: categoryKey,
          group: `${age}-${gender}`,
          weight,
          label: `${age} ${gender} ${weight} kg`,
          athleteCount: athletes.length,
          hasDrawing: !!drawing?.matches.length,
        });
      });
    });
  });

  return (
    <div className="km-page km-categories max-w-6xl mx-auto p-8">
      <div className="bg-white rounded-lg shadow-lg p-8">
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => onNavigate('home')}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div>
            <h1 className="text-gray-800">{event.name}</h1>
            <p className="text-gray-600">
              {event.location} • {event.date}
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        {error && <p role="alert" className="p-4 mb-4 bg-red-50 text-red-700 rounded-lg">{error}</p>}
        <div className="mb-8 flex flex-wrap gap-4">
          <button onClick={() => onNavigate('set-weight-classes', eventId)} className="flex items-center gap-2 px-6 py-3 border border-gray-300 rounded-lg text-gray-700"><Settings size={20} /> Atur Kelas Berat</button>
          <button
            onClick={() => onNavigate('athlete-registration', eventId)}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Users className="w-5 h-5" />
            Manage Athletes
          </button>
          <button
            onClick={() => onNavigate('contest-order', eventId)}
            className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            View Contest Order
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {/* Categories */}
        <div>
          <h2 className="text-gray-800 mb-6">Competition Categories</h2>

          {categories.length === 0 ? (
            <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-300 rounded-lg">
              No categories configured. Please add weight classes to the event.
            </div>
          ) : (
            <div className="km-category-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((category) => (
                <div
                  key={category.key}
                  className="p-6 border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:shadow-md transition-all text-left"
                >
                  <button onClick={() => onNavigate('drawing', eventId, category.key)} className="w-full text-left">
                  <div className="flex items-start justify-between mb-2">
                    <div className="text-gray-800">{category.label}</div>
                    {category.hasDrawing && (
                      <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded">
                        Draw Complete
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="w-4 h-4" />
                    <span>
                      {category.athleteCount} {category.athleteCount === 1 ? 'athlete' : 'athletes'}
                    </span>
                  </div>
                  {category.athleteCount === 0 && (
                    <p className="text-gray-400 mt-2">No athletes registered</p>
                  )}
                  {category.athleteCount > 0 && !category.hasDrawing && (
                    <p className="text-blue-600 mt-2">Click to generate drawing</p>
                  )}
                  {category.athleteCount > 0 && category.hasDrawing && (
                    <p className="text-green-600 mt-2">Click to view/edit drawing</p>
                  )}
                  </button>
                  <button aria-label={`Hapus kelas ${category.label}`} onClick={() => {
                    const drawing = getDrawing(eventId, category.key);
                    if (!window.confirm(`Hapus kelas ${category.label}? ${category.athleteCount} atlet dan ${drawing?.matches.length || 0} pertandingan beserta hasilnya akan dihapus permanen dari event ini.`)) return;
                    try { deleteWeightClass(eventId, category.group, category.weight); setError(''); }
                    catch (e) { setError(e instanceof Error ? e.message : 'Kelas gagal dihapus.'); }
                  }} className="flex items-center gap-2 mt-4 text-red-600"><Trash2 size={16} /> Hapus kelas</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary */}
        <div className="mt-8 pt-6 border-t border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <div className="text-gray-600 mb-1">Total Categories</div>
              <div className="text-blue-600">{categories.length}</div>
            </div>
            <div className="p-4 bg-green-50 rounded-lg">
              <div className="text-gray-600 mb-1">Total Athletes</div>
              <div className="text-green-600">
                {categories.reduce((sum, cat) => sum + cat.athleteCount, 0)}
              </div>
            </div>
            <div className="p-4 bg-purple-50 rounded-lg">
              <div className="text-gray-600 mb-1">Drawings Complete</div>
              <div className="text-purple-600">
                {categories.filter((cat) => cat.hasDrawing).length} / {categories.length}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
