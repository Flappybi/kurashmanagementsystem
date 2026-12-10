import { useState } from 'react';
import { Trophy } from 'lucide-react';
import { Home } from './components/Home';
import { CreateEvent } from './components/CreateEvent';
import { SetWeightClasses } from './components/SetWeightClasses';
import { AthleteRegistration } from './components/AthleteRegistration';
import { CategoryView } from './components/CategoryView';
import { DrawingScreen } from './components/DrawingScreen';
import { DrawingValidation } from './components/DrawingValidation';
import { ContestOrder } from './components/ContestOrder';
import { TournamentProvider } from './context/TournamentContext';
import { ScoreboardSyncProvider } from './context/ScoreboardSyncContext';

type Screen =
  | 'home'
  | 'create-event'
  | 'set-weight-classes'
  | 'athlete-registration'
  | 'category-view'
  | 'drawing'
  | 'drawing-validation'
  | 'contest-order';

const screenLabels: Record<Screen, string> = {
  home: 'Overview',
  'create-event': 'Create Event',
  'set-weight-classes': 'Weight Classes',
  'athlete-registration': 'Athletes',
  'category-view': 'Competition Categories',
  drawing: 'Drawing',
  'drawing-validation': 'Drawing Validation',
  'contest-order': 'Urutan Pertandingan',
};

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('home');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const navigateTo = (
    screen: Screen,
    eventId?: string,
    category?: string
  ) => {
    setCurrentScreen(screen);
    setSelectedEventId(eventId ?? null);
    setSelectedCategory(category ?? null);
  };

  return (
    <TournamentProvider>
      <ScoreboardSyncProvider>
      <div className="km-app min-h-screen bg-gray-50">
        <header className="km-topbar print:hidden">
          <div className="km-topbar-inner">
            <div className="km-brand"><span className="km-brand-icon"><Trophy size={23} /></span><div><strong>KURASH</strong><span>Tournament Management</span></div></div>
            <div className="km-current-screen"><span>Workspace</span><strong>{screenLabels[currentScreen]}</strong></div>
          </div>
        </header>
        {currentScreen === 'home' && (
          <Home onNavigate={navigateTo} />
        )}

        {currentScreen === 'create-event' && (
          <CreateEvent onNavigate={navigateTo} />
        )}

        {currentScreen === 'set-weight-classes' && selectedEventId && (
          <SetWeightClasses
            eventId={selectedEventId}
            onNavigate={navigateTo}
          />
        )}

        {currentScreen === 'athlete-registration' && selectedEventId && (
          <AthleteRegistration
            eventId={selectedEventId}
            onNavigate={navigateTo}
          />
        )}

        {currentScreen === 'category-view' && selectedEventId && (
          <CategoryView
            eventId={selectedEventId}
            onNavigate={navigateTo}
          />
        )}

        {currentScreen === 'drawing' &&
          selectedEventId &&
          selectedCategory && (
            <DrawingScreen
              eventId={selectedEventId}
              category={selectedCategory}
              onNavigate={navigateTo}
            />
          )}

        {currentScreen === 'drawing-validation' &&
          selectedEventId &&
          selectedCategory && (
            <DrawingValidation
              eventId={selectedEventId}
              category={selectedCategory}
              onNavigate={navigateTo}
            />
          )}

        {currentScreen === 'contest-order' && selectedEventId && (
          <ContestOrder
            eventId={selectedEventId}
            onNavigate={navigateTo}
          />
        )}
      </div>
      </ScoreboardSyncProvider>
    </TournamentProvider>
  );
}
