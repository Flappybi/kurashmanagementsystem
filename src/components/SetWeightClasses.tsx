import { useState } from 'react';
import { useTournament } from '../context/TournamentContext';
import { PlusCircle, Trash2, ArrowRight, ArrowLeft, Check } from 'lucide-react';

interface SetWeightClassesProps {
  eventId: string;
  onNavigate: (screen: 'athlete-registration' | 'category-view', eventId: string) => void;
}

export function SetWeightClasses({ eventId, onNavigate }: SetWeightClassesProps) {
  const { getEvent, updateEvent, deleteWeightClass, getAthletesByCategory, getDrawing } = useTournament();
  const event = getEvent(eventId);

  const [activeTab, setActiveTab] = useState(() => event?.ageCategories[0] && event?.genders[0] ? `${event.ageCategories[0]}-${event.genders[0]}` : '');
  const weightClasses = event?.weightClasses || {};
  const [newWeightClass, setNewWeightClass] = useState('');
  const [showSavedIndicator, setShowSavedIndicator] = useState(false);
  const [error, setError] = useState('');

  if (!event) {
    return <div className="p-8">Event not found</div>;
  }

  const tabs = event.ageCategories.flatMap((age) =>
    event.genders.map((gender) => `${age}-${gender}`)
  );

  const handleAddWeightClass = () => {
    if (!newWeightClass.trim()) {
      alert('Please enter a weight class');
      return;
    }

    const existing = weightClasses[activeTab] || [];
    if (existing.includes(newWeightClass.trim())) {
      alert('This weight class already exists');
      return;
    }

    try {
      updateEvent(eventId, { weightClasses: {
        ...weightClasses,
        [activeTab]: [...existing, newWeightClass.trim()].sort((a, b) => parseInt(a.replace(/[+-]/g, '')) - parseInt(b.replace(/[+-]/g, ''))),
      } });
      setShowSavedIndicator(true); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Kelas gagal disimpan.'); return; }
    setNewWeightClass('');
  };

  const handleDeleteWeightClass = (weightClass: string) => {
    const category = `${activeTab}-${weightClass}`;
    const athleteCount = getAthletesByCategory(eventId, category).length;
    const matchCount = getDrawing(eventId, category)?.matches.length || 0;
    if (!window.confirm(`Hapus kelas ${activeTab} ${weightClass} kg? ${athleteCount} atlet dan ${matchCount} pertandingan beserta hasilnya akan dihapus permanen dari event ini.`)) return;
    try {
      deleteWeightClass(eventId, activeTab, weightClass);
      setShowSavedIndicator(true); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Kelas gagal dihapus.'); }
  };

  const handleSave = () => {
    // Check if all tabs have at least one weight class
    for (const tab of tabs) {
      if (!weightClasses[tab] || weightClasses[tab].length === 0) {
        alert(`Please add at least one weight class for ${tab}`);
        return;
      }
    }

    onNavigate('athlete-registration', eventId);
  };

  return (
    <div className="km-page km-weights max-w-5xl mx-auto p-8">
      <div className="bg-white rounded-lg shadow-lg p-8">
        <button onClick={() => onNavigate('category-view', eventId)} className="flex items-center gap-2 mb-6 text-gray-600"><ArrowLeft size={18} /> Kembali ke kategori</button>
        {error && <p role="alert" className="p-4 mb-4 bg-red-50 text-red-700 rounded-lg">{error}</p>}
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-gray-800">Set Weight Classes</h1>
          {showSavedIndicator && (
            <div className="flex items-center gap-2 px-3 py-1 bg-green-50 text-green-700 rounded-lg animate-pulse">
              <Check className="w-4 h-4" />
              <span>Saved</span>
            </div>
          )}
        </div>
        <p className="text-gray-600 mb-8">{event.name}</p>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-200">
          {tabs.map((tab) => {
            const count = weightClasses[tab]?.length || 0;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 transition-colors relative ${
                  activeTab === tab
                    ? 'border-b-2 border-blue-600 text-blue-600'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                {tab.replace('-', ' ')}
                {count > 0 && (
                  <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Weight Class Input */}
        <div className="mb-8">
          <label className="block text-gray-700 mb-2">Add Weight Class</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newWeightClass}
              onChange={(e) => setNewWeightClass(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAddWeightClass()}
              placeholder="e.g., -60, -66, -73, +100"
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleAddWeightClass}
              className="flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <PlusCircle className="w-5 h-5" />
              Add
            </button>
          </div>
          <p className="text-gray-500 mt-2">
            Enter weight in kg format (e.g., -60 for under 60kg, +100 for over 100kg)
          </p>
        </div>

        {/* Weight Class List */}
        <div className="mb-8">
          <h3 className="text-gray-700 mb-4">
            Weight Classes for {activeTab.replace('-', ' ')}
          </h3>
          {(!weightClasses[activeTab] || weightClasses[activeTab].length === 0) ? (
            <div className="text-center py-8 text-gray-400 border-2 border-dashed border-gray-300 rounded-lg">
              No weight classes added yet
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {weightClasses[activeTab].map((wc) => (
                <div
                  key={wc}
                  className="flex items-center justify-between px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg"
                >
                  <span className="text-blue-700">{wc} kg</span>
                  <button
                    aria-label={`Hapus kelas ${wc}`}
                    onClick={() => handleDeleteWeightClass(wc)}
                    className="text-red-600 hover:text-red-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="pt-6 border-t border-gray-200 flex justify-between">
          <div className="text-gray-600">
            {Object.values(weightClasses).flat().length} weight classes defined across {tabs.length} categories
          </div>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Save & Continue
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}