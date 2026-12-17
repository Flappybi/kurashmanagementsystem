import { createContext, useContext } from 'react';
import type { LiveMatchSession } from '../lib/scoreboardProtocol';

export interface SyncContext {
  connected: boolean; syncEnabled: boolean; error: string; notice: string;
  activeSessions: Record<string, LiveMatchSession | null>;
  legacySessions: Record<string, boolean>;
  deleteEventData(eventId: string, sessionIds: string[]): Promise<void>;
  prepare(matchId: string, replaceLegacy?: boolean): Promise<void>; retry(): Promise<void>; setSyncEnabled(value: boolean): void;
}

export const SyncContextStore = createContext<SyncContext | null>(null);
export const useScoreboardSync = () => useContext(SyncContextStore);
