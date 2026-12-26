import { createContext, useContext } from 'react';
import type { Services } from '../platform/services';
import type { User } from '../core/types.ts';

export type AppState = Services & {
  user: User;
  setUser: (u: User) => void;
  logout: () => Promise<void>;
};
export const AppContext = createContext<AppState | null>(null);
export const useApp = () => useContext(AppContext)!;

import type { Target } from '../core/types.ts';
export type { Target };
export type Routes = {
  Tabs: undefined;
  AddContact: undefined;
  GroupForm: { groupId?: string };
  Group: { groupId: string };
  EditProfile: undefined;
  Password: undefined;
  DeleteAccount: undefined;
  Thread: { target: Target };
  Talk: { target?: Target } | undefined;
};
