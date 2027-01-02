'use client';

// BT-310: the owner's clock, for what turns at an hour of the day while the page stays open.

import { useSyncExternalStore } from 'react';
import { localMoment, todayISO } from '@/lib/dates';
import { lastTurn, type Mission } from '@/lib/missions';
import { watchClock } from './useGameStart';

/** "2026-12-29 18:00": drawn again every minute. */
export const useNow = (): string => useSyncExternalStore(watchClock, () => localMoment(), () => '');

/** The app's day: drawn again only when it turns (05:00). */
export const useToday = (): string => useSyncExternalStore(watchClock, () => todayISO(), () => todayISO());

/** The same for who is on and who is over: drawn again only when a mission starts or is due. */
export const useMissionTurn = (missions: Mission[]): string => useSyncExternalStore(watchClock, () => lastTurn(missions, localMoment()), () => '');
