import { isLiveMatchSession, isScoreboardResult } from './scoreboardProtocol';
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
const hasStrings = (value: Record<string, unknown>, fields: string[]) => fields.every(field => typeof value[field] === 'string');
const genders = ['Male', 'Female'];

export function validEvent(value: unknown): boolean {
  return record(value) && hasStrings(value, ['id', 'name', 'organizer', 'location', 'date']) &&
    typeof value.tatamiCount === 'number' && Number.isInteger(value.tatamiCount) && value.tatamiCount > 0 &&
    strings(value.ageCategories) && value.ageCategories.every(age => age.trim().length > 0) && new Set(value.ageCategories).size === value.ageCategories.length &&
    strings(value.genders) && value.genders.every(gender => genders.includes(gender)) &&
    record(value.weightClasses) && Object.values(value.weightClasses).every(strings);
}

export function validAthlete(value: unknown): boolean {
  return record(value) && hasStrings(value, ['id', 'eventId', 'name', 'country', 'province', 'club', 'weightClass', 'categoryKey']) &&
    typeof value.ageCategory === 'string' && value.ageCategory.trim().length > 0 &&
    typeof value.gender === 'string' && genders.includes(value.gender);
}

export function validDrawing(value: unknown): boolean {
  if (!record(value) || !hasStrings(value, ['eventId', 'category']) || !['round-robin', 'elimination'].includes(value.system as string) || !Array.isArray(value.matches)) return false;
  return value.matches.every(match => record(match) && hasStrings(match, ['id', 'round']) &&
    (match.scoreboardSession === undefined || isLiveMatchSession(match.scoreboardSession)) &&
    (match.scoreboardResult === undefined || isScoreboardResult(match.scoreboardResult)) &&
    (match.scoreboardPrepared === undefined || typeof match.scoreboardPrepared === 'boolean') &&
    (match.blue === null || validAthlete(match.blue)) && (match.green === null || validAthlete(match.green)) &&
    (match.status === undefined || ['pending', 'live', 'finished'].includes(match.status as string)) &&
    (match.winner === undefined || ['blue', 'green', 'draw'].includes(match.winner as string)) &&
    (match.sourceMatchIds === undefined || (strings(match.sourceMatchIds) && match.sourceMatchIds.length === 2)));
}
