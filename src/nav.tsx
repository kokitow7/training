import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { SessionKey } from './lib/types';

export type Tab = 'today' | 'history' | 'progress' | 'health' | 'settings';

export type Route =
  | { r: 'session' }
  | { r: 'program' }
  | { r: 'preview'; week: number; key: SessionKey }
  | { r: 'workout'; id: string }
  | { r: 'exercise'; ex: string; name: string }
  | { r: 'warmup' }
  | { r: 'shortcut' };

export interface Nav {
  tab: Tab;
  stack: Route[];
  setTab: (t: Tab) => void;
  push: (r: Route) => void;
  pop: () => void;
  reset: (r?: Route) => void;
}

export const NavCtx = createContext<Nav>(null as unknown as Nav);
export const useNav = () => useContext(NavCtx);
