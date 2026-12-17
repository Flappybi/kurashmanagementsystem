import { useTournament } from '../context/TournamentContext';
import { useScoreboardSync } from '../context/ScoreboardSyncContextBase';
import { useState } from 'react';
import { PlusCircle, List, Trophy, Trash2 } from 'lucide-react';

interface HomeProps {
  onNavigate: (screen: 'create-event' | 'athlete-registration' | 'category-view', eventId?: string) => void;
}

export function Home({ onNavigate }: HomeProps) {
  const { events, drawings, getAthletesByEvent, getAllMatches, deleteEvent } = useTournament();
  const sync = useScoreboardSync();
  const [error, setError] = useState('');
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);

  const recentEvent = events.length > 0 ? events[events.length - 1] : null;

  return (
    <div className="km-page km-home max-w-5xl mx-auto p-8">
      {/* Logo */}
      <div className="km-home-hero text-center mb-12">
        <div className="inline-flex items-center gap-3 mb-4">
          <Trophy className="w-12 h-12 text-blue-600" />
          <h1 className="text-blue-600">Kurash Tournament Manager</h1>
        </div>
        <p className="text-gray-600">Professional competition management for organizers</p>
      </div>

      {/* Main Action Buttons */}
      <div className="km-home-actions grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
        <button
          onClick={() => onNavigate('create-event')}
          className="flex items-center gap-4 p-6 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow border-2 border-blue-500"
        >
          <PlusCircle className="w-10 h-10 text-blue-600" />
          <div className="text-left">
            <div className="text-blue-600">Create New Event</div>
            <p className="text-gray-500">Set up a new tournament</p>
          </div>
        </button>

        <button
          onClick={() => {
            if (recentEvent) {
              onNavigate('category-view', recentEvent.id);
            }
          }}
          disabled={!recentEvent}
          className="flex items-center gap-4 p-6 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow border-2 border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <List className="w-10 h-10 text-gray-700" />
          <div className="text-left">
            <div className="text-gray-700">Event List</div>
            <p className="text-gray-500">View and manage events</p>
          </div>
        </button>
      </div>

      {/* Summary Information */}
      <div className="km-overview bg-white rounded-lg shadow-md p-8">
        <h2 className="text-gray-800 mb-6">Overview</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-4 bg-blue-50 rounded-lg">
            <div className="text-gray-600 mb-2">Total Events</div>
            <div className="text-blue-600">{events.length}</div>
          </div>

          {recentEvent && (
            <div className="p-4 bg-green-50 rounded-lg">
              <div className="text-gray-600 mb-2">Most Recent Event</div>
              <div className="text-green-700">{recentEvent.name}</div>
              <p className="text-gray-500">{recentEvent.location} • {recentEvent.date}</p>
            </div>
          )}
        </div>
      </div>

      {/* Event List */}
      {error && <p role="alert" className="mt-6 p-4 bg-red-50 text-red-700 rounded-lg">{error}</p>}
      {events.length > 0 && (
        <div className="km-event-list mt-8 bg-white rounded-lg shadow-md p-8">
          <h2 className="text-gray-800 mb-6">All Events</h2>
          <div className="space-y-4">
            {events.map((event) => (
              <div
                key={event.id}
                className="p-4 border border-gray-200 rounded-lg hover:border-blue-500 transition-colors"
              >
                <div className="flex flex-wrap justify-between items-center gap-4">
                  <button onClick={() => onNavigate('category-view', event.id)} className="flex-1 text-left" aria-label={`Buka event ${event.name}`}>
                    <div className="text-gray-800">{event.name}</div>
                    <p className="text-gray-500">
                      {event.location} • {event.date}
                    </p>
                  </button>
                  <div className="flex items-center gap-4">
                    <span className="text-gray-500">{event.tatamiCount} Tatami</span>
                    <button aria-label={`Hapus event ${event.name}`} onClick={() => {
                      const athleteCount = getAthletesByEvent(event.id).length;
                      const matchCount = getAllMatches(event.id).length;
                      if (!window.confirm(`Hapus event "${event.name}"? Seluruh kelas, ${athleteCount} atlet, dan ${matchCount} pertandingan beserta hasilnya akan dihapus dari perangkat ini dan Firebase.`)) return;
                      setDeletingEventId(event.id); setError('');
                      return (async () => {
                        try {
                          const sessionIds = drawings.filter(d => d.eventId === event.id).flatMap(d => d.matches.map(m => m.scoreboardSession?.sessionId).filter((id): id is string => Boolean(id)));
                          await sync?.deleteEventData(event.id, sessionIds);
                          deleteEvent(event.id);
                        } catch (e) { setError(e instanceof Error ? e.message : 'Event gagal dihapus.'); }
                        finally { setDeletingEventId(null); }
                      })();
                    }} disabled={deletingEventId !== null} className="flex items-center gap-2 px-3 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50"><Trash2 size={16} /> {deletingEventId === event.id ? 'Menghapus…' : 'Hapus event'}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 text-center text-gray-400">
        <p>Admin Access Only</p>
      </div>
    </div>
  );
}
