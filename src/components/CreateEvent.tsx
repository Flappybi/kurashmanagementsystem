import { useState } from 'react';
import { useTournament, Event, AgeCategory, Gender } from '../context/TournamentContext';
import { ArrowRight, Calendar, MapPin, Plus, Users } from 'lucide-react';

interface CreateEventProps {
  onNavigate: (screen: 'set-weight-classes', eventId: string) => void;
}

export function CreateEvent({ onNavigate }: CreateEventProps) {
  const { addEvent } = useTournament();
  const [customAgeCategory, setCustomAgeCategory] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    organizer: '',
    location: '',
    date: '',
    tatamiCount: 1,
    ageCategories: [] as AgeCategory[],
    genders: [] as Gender[],
  });

  const handleCheckbox = (category: 'ageCategories' | 'genders', value: string) => {
    setFormData((prev) => {
      const current = prev[category];
      if (current.some(item => item === value)) {
        return {
          ...prev,
          [category]: current.filter((item) => item !== value),
        };
      } else {
        return {
          ...prev,
          [category]: [...current, value],
        };
      }
    });
  };

  const addCustomAgeCategory = () => {
    const name = customAgeCategory.trim();
    if (!name) return;
    if (formData.ageCategories.some(category => category.toLowerCase() === name.toLowerCase())) {
      alert('Kategori usia tersebut sudah dipilih.');
      return;
    }
    setFormData(previous => ({ ...previous, ageCategories: [...previous.ageCategories, name] }));
    setCustomAgeCategory('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.organizer || !formData.location || !formData.date) {
      alert('Please fill in all required fields');
      return;
    }

    if (formData.ageCategories.length === 0 || formData.genders.length === 0) {
      alert('Please select at least one age category and gender');
      return;
    }

    const newEvent: Event = {
      id: Date.now().toString(),
      name: formData.name,
      organizer: formData.organizer,
      location: formData.location,
      date: formData.date,
      tatamiCount: formData.tatamiCount,
      ageCategories: formData.ageCategories,
      genders: formData.genders,
      weightClasses: {},
      createdAt: new Date(),
    };

    addEvent(newEvent);
    onNavigate('set-weight-classes', newEvent.id);
  };

  return (
    <div className="km-page km-create max-w-4xl mx-auto p-8">
      <div className="bg-white rounded-lg shadow-lg p-8">
        <h1 className="text-gray-800 mb-8">Create New Event</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information */}
          <div>
            <label className="block text-gray-700 mb-2">Event Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g., National Kurash Championship 2024"
            />
          </div>

          <div>
            <label className="block text-gray-700 mb-2">Organizer *</label>
            <input
              type="text"
              value={formData.organizer}
              onChange={(e) => setFormData({ ...formData, organizer: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Organization name"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-700 mb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Location *
              </label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="City, Venue"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-2 flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Event Date *
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-gray-700 mb-2 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Number of Tatami *
            </label>
            <input
              type="number"
              min="1"
              max="10"
              value={formData.tatamiCount}
              onChange={(e) => setFormData({ ...formData, tatamiCount: parseInt(e.target.value) || 1 })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Age Categories */}
          <div>
            <label className="block text-gray-700 mb-3">Age Categories *</label>
            <div className="space-y-2">
              {(['Cadet', 'Junior', 'Senior'] as AgeCategory[]).map((category) => (
                <label key={category} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.ageCategories.includes(category)}
                    onChange={() => handleCheckbox('ageCategories', category)}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="text-gray-700">{category}</span>
                </label>
              ))}
              {formData.ageCategories.filter(category => !['Cadet', 'Junior', 'Senior'].includes(category)).map(category => (
                <label key={category} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked
                    onChange={() => handleCheckbox('ageCategories', category)}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="text-gray-700">{category} <span className="text-xs text-gray-500">(custom)</span></span>
                </label>
              ))}
            </div>
            <div className="mt-4">
              <label className="block text-gray-700 mb-2">Tambah kategori usia custom</label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={customAgeCategory}
                  onChange={event => setCustomAgeCategory(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCustomAgeCategory(); } }}
                  className="flex-1 min-w-48 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Contoh: Pra-Cadet, Veteran, U-21"
                />
                <button type="button" onClick={addCustomAgeCategory} className="inline-flex items-center gap-2 px-4 py-2 border rounded-lg text-gray-700">
                  <Plus size={16} /> Tambahkan
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">Kategori yang ditambahkan akan muncul saat mengatur kelas berat dan mendaftarkan atlet.</p>
            </div>
          </div>

          {/* Gender Options */}
          <div>
            <label className="block text-gray-700 mb-3">Gender *</label>
            <div className="space-y-2">
              {(['Male', 'Female'] as Gender[]).map((gender) => (
                <label key={gender} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.genders.includes(gender)}
                    onChange={() => handleCheckbox('genders', gender)}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="text-gray-700">{gender}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-6 border-t border-gray-200">
            <button
              type="submit"
              className="w-full md:w-auto flex items-center justify-center gap-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Continue
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
