import { useState } from 'react';
import { useTournament, Athlete, AgeCategory, Gender } from '../context/TournamentContext';
import { PlusCircle, Edit2, Trash2, ArrowRight } from 'lucide-react';

interface AthleteRegistrationProps {
  eventId: string;
  onNavigate: (screen: 'category-view', eventId: string) => void;
}

export function AthleteRegistration({ eventId, onNavigate }: AthleteRegistrationProps) {
  const { getEvent, athletes, addAthlete, updateAthlete, deleteAthlete, getAthletesByEvent } = useTournament();
  const event = getEvent(eventId);
  const eventAthletes = getAthletesByEvent(eventId);

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    gender: '' as Gender | '',
    ageCategory: '' as AgeCategory | '',
    country: '',
    province: '',
    club: '',
    weightClass: '',
  });

  if (!event) {
    return <div className="p-8">Event not found</div>;
  }

  const availableWeightClasses =
    formData.ageCategory && formData.gender
      ? event.weightClasses[`${formData.ageCategory}-${formData.gender}`] || []
      : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.gender || !formData.ageCategory || !formData.weightClass || !formData.club) {
      alert('Please fill in all required fields');
      return;
    }

    const categoryKey = `${formData.ageCategory}-${formData.gender}-${formData.weightClass}`;

    if (isEditing && editingId) {
      updateAthlete(editingId, {
        name: formData.name,
        gender: formData.gender as Gender,
        ageCategory: formData.ageCategory as AgeCategory,
        country: formData.country,
        province: formData.province,
        club: formData.club,
        weightClass: formData.weightClass,
        categoryKey,
      });
      setIsEditing(false);
      setEditingId(null);
    } else {
      const newAthlete: Athlete = {
        id: Date.now().toString(),
        eventId,
        name: formData.name,
        gender: formData.gender as Gender,
        ageCategory: formData.ageCategory as AgeCategory,
        country: formData.country,
        province: formData.province,
        club: formData.club,
        weightClass: formData.weightClass,
        categoryKey,
      };
      addAthlete(newAthlete);
    }

    // Reset form
    setFormData({
      name: '',
      gender: formData.gender,
      ageCategory: formData.ageCategory,
      country: '',
      province: '',
      club: '',
      weightClass: '',
    });
  };

  const handleEdit = (athlete: Athlete) => {
    setFormData({
      name: athlete.name,
      gender: athlete.gender,
      ageCategory: athlete.ageCategory,
      country: athlete.country,
      province: athlete.province,
      club: athlete.club,
      weightClass: athlete.weightClass,
    });
    setIsEditing(true);
    setEditingId(athlete.id);
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this athlete?')) {
      deleteAthlete(id);
    }
  };

  return (
    <div className="km-page km-athletes max-w-6xl mx-auto p-8">
      <div className="bg-white rounded-lg shadow-lg p-8 mb-8">
        <h1 className="text-gray-800 mb-2">Athlete Registration</h1>
        <p className="text-gray-600 mb-8">{event.name}</p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-700 mb-2">Athlete Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Full name"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-2">Club *</label>
              <input
                type="text"
                value={formData.club}
                onChange={(e) => setFormData({ ...formData, club: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Club name"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-gray-700 mb-2">Age Category *</label>
              <select
                value={formData.ageCategory}
                onChange={(e) => setFormData({ ...formData, ageCategory: e.target.value as AgeCategory, weightClass: '' })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select category</option>
                {event.ageCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-gray-700 mb-2">Gender *</label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value as Gender, weightClass: '' })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select gender</option>
                {event.genders.map((gender) => (
                  <option key={gender} value={gender}>
                    {gender}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-gray-700 mb-2">Weight Class *</label>
              <select
                value={formData.weightClass}
                onChange={(e) => setFormData({ ...formData, weightClass: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!formData.ageCategory || !formData.gender}
              >
                <option value="">Select weight</option>
                {availableWeightClasses.map((wc) => (
                  <option key={wc} value={wc}>
                    {wc} kg
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-700 mb-2">Country</label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Country"
              />
            </div>

            <div>
              <label className="block text-gray-700 mb-2">Province / Region</label>
              <input
                type="text"
                value={formData.province}
                onChange={(e) => setFormData({ ...formData, province: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Province or Region"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              {isEditing ? (
                <>
                  <Edit2 className="w-5 h-5" />
                  Update Athlete
                </>
              ) : (
                <>
                  <PlusCircle className="w-5 h-5" />
                  Add Athlete
                </>
              )}
            </button>
            {isEditing && (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setEditingId(null);
                  setFormData({
                    name: '',
                    gender: '',
                    ageCategory: '',
                    country: '',
                    province: '',
                    club: '',
                    weightClass: '',
                  });
                }}
                className="px-6 py-3 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Athletes List */}
      <div className="bg-white rounded-lg shadow-lg p-8">
        <h2 className="text-gray-800 mb-6">Registered Athletes ({eventAthletes.length})</h2>
        
        {eventAthletes.length === 0 ? (
          <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-300 rounded-lg">
            No athletes registered yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-gray-700">Name</th>
                  <th className="text-left py-3 px-4 text-gray-700">Category</th>
                  <th className="text-left py-3 px-4 text-gray-700">Weight</th>
                  <th className="text-left py-3 px-4 text-gray-700">Club</th>
                  <th className="text-left py-3 px-4 text-gray-700">Country</th>
                  <th className="text-center py-3 px-4 text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {eventAthletes.map((athlete) => (
                  <tr key={athlete.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-gray-800">{athlete.name}</td>
                    <td className="py-3 px-4 text-gray-600">
                      {athlete.ageCategory} {athlete.gender}
                    </td>
                    <td className="py-3 px-4 text-gray-600">{athlete.weightClass} kg</td>
                    <td className="py-3 px-4 text-gray-600">{athlete.club}</td>
                    <td className="py-3 px-4 text-gray-600">{athlete.country || '-'}</td>
                    <td className="py-3 px-4">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => handleEdit(athlete)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(athlete.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-gray-200 flex justify-end">
          <button
            onClick={() => onNavigate('category-view', eventId)}
            className="flex items-center gap-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Continue to Categories
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
