import { useTournament } from '../context/TournamentContext';
import { generateDrawing } from '../lib/tournament';
import { ArrowLeft, AlertTriangle, CheckCircle, Wrench } from 'lucide-react';

interface DrawingValidationProps {
  eventId: string;
  category: string;
  onNavigate: (screen: 'drawing' | 'category-view', eventId?: string, category?: string) => void;
}

export function DrawingValidation({ eventId, category, onNavigate }: DrawingValidationProps) {
  const { getEvent, getDrawing, getAthletesByCategory, updateDrawing } = useTournament();
  const event = getEvent(eventId);
  const drawing = getDrawing(eventId, category);

  if (!event || !drawing) {
    return <div className="p-8">Drawing not found</div>;
  }

  const handleAutoFix = () => {
    if (drawing.matches.some(m => m.status === 'live' || (m.status === 'finished' && !m.isBye))) {
      alert('Drawing sudah memiliki hasil. Reset hasil sebelum mengubah pasangan.');
      return;
    }
    try {
      const repaired = generateDrawing(eventId, category, getAthletesByCategory(eventId, category), true, drawing.autoAssignColors, event.tatamiCount);
      updateDrawing(eventId, category, repaired);
      if (!repaired.warnings.length) onNavigate('drawing', eventId, category);
    } catch (e) { alert(e instanceof Error ? e.message : 'Drawing gagal diperbaiki.'); }
  };

  const handleContinue = () => {
    try {
      updateDrawing(eventId, category, { validated: true });
      onNavigate('category-view', eventId);
    } catch (e) { alert(e instanceof Error ? e.message : 'Validasi gagal disimpan.'); }
  };

  return (
    <div className="km-page km-validation max-w-4xl mx-auto p-8">
      <div className="bg-white rounded-lg shadow-lg p-8">
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => onNavigate('drawing', eventId, category)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div>
            <h1 className="text-gray-800">Drawing Validation</h1>
            <p className="text-gray-600">{event.name} • {category.replace(/-/g, ' ')}</p>
          </div>
        </div>

        {drawing.warnings.length === 0 ? (
          <div className="mb-8">
            <div className="flex items-center gap-3 p-6 bg-green-50 border border-green-200 rounded-lg mb-6">
              <CheckCircle className="w-8 h-8 text-green-600" />
              <div>
                <div className="text-green-800">No Issues Detected</div>
                <p className="text-green-600">The drawing is valid and ready to use.</p>
              </div>
            </div>
            <button
              onClick={handleContinue}
              className="w-full px-8 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              Continue
            </button>
          </div>
        ) : (
          <div>
            <div className="mb-8">
              <div className="flex items-center gap-3 p-6 bg-yellow-50 border border-yellow-200 rounded-lg mb-6">
                <AlertTriangle className="w-8 h-8 text-yellow-600" />
                <div>
                  <div className="text-yellow-800">Potential Conflicts Detected</div>
                  <p className="text-yellow-600">
                    The system has identified {drawing.warnings.length} potential{' '}
                    {drawing.warnings.length === 1 ? 'issue' : 'issues'} with the drawing.
                  </p>
                </div>
              </div>

              {/* Warning List */}
              <div className="mb-8 space-y-3">
                <h3 className="text-gray-700">Warnings:</h3>
                {drawing.warnings.map((warning, index) => (
                  <div
                    key={index}
                    className="p-4 bg-white border-l-4 border-yellow-500 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
                      <div className="text-gray-700">{warning}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recommendations */}
              <div className="mb-8 p-6 bg-blue-50 rounded-lg">
                <h3 className="text-blue-900 mb-3">Recommendations</h3>
                <ul className="space-y-2 text-blue-800">
                  <li className="flex items-start gap-2">
                    <span>•</span>
                    <span>
                      Athletes from the same club should ideally meet in later rounds to ensure fair
                      competition
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span>•</span>
                    <span>
                      You can use the Auto-fix feature to automatically resolve conflicts, or manually
                      regenerate the drawing
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span>•</span>
                    <span>
                      If these matchups are acceptable, you can continue without changes
                    </span>
                  </li>
                </ul>
              </div>

              {/* Action Buttons */}
              <div className="space-y-4">
                <button
                  onClick={handleAutoFix}
                  className="w-full flex items-center justify-center gap-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Wrench className="w-5 h-5" />
                  Auto-fix Issues
                </button>
                <button
                  onClick={handleContinue}
                  className="w-full px-8 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                >
                  Continue Without Changes
                </button>
                <button
                  onClick={() => onNavigate('drawing', eventId, category)}
                  className="w-full px-8 py-3 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Back to Drawing
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Info Box */}
        <div className="mt-8 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <p className="text-gray-600">
            <strong>Note:</strong> The final decision on match pairings remains with the organizer.
            These warnings are provided as guidance to help ensure fair competition.
          </p>
        </div>
      </div>
    </div>
  );
}
