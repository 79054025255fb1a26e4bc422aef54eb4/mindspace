import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { uid } from './store';
import { Comment, Person } from './types';

/** Local only for now (no backend yet): what I liked, saved and commented. Kept on the phone. */
const KEY = 'mindspace.social.v1';

/** Until there are accounts, my comments are signed with this name. */
export const ME = 'moi';

type Saved = { liked: string[]; saved: string[]; comments: Record<string, Comment[]> };

type Social = {
  isLiked: (id: string) => boolean;
  isSaved: (id: string) => boolean;
  toggleLike: (id: string) => void;
  toggleSave: (id: string) => void;
  /** Everyone's comments on a brain, mine included (oldest first). */
  commentsOf: (p: Person) => Comment[];
  addComment: (personId: string, text: string) => void;
};

const Ctx = createContext<Social | null>(null);

export function SocialProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Saved>({ liked: [], saved: [], comments: {} });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setState((s) => ({ ...s, ...JSON.parse(raw) })))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const value = useMemo<Social>(() => {
    const toggle = (list: string[], id: string) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    return {
      isLiked: (id) => state.liked.includes(id),
      isSaved: (id) => state.saved.includes(id),
      toggleLike: (id) => setState((s) => ({ ...s, liked: toggle(s.liked, id) })),
      toggleSave: (id) => setState((s) => ({ ...s, saved: toggle(s.saved, id) })),
      commentsOf: (p) => [...p.comments, ...(state.comments[p.id] ?? [])],
      addComment: (personId, text) =>
        setState((s) => ({
          ...s,
          comments: {
            ...s.comments,
            [personId]: [...(s.comments[personId] ?? []), { id: uid(), author: ME, text }],
          },
        })),
    };
  }, [state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSocial() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSocial outside SocialProvider');
  return v;
}

/** 1248 → "1 248" (French thousands separator). */
export const formatCount = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** 2 → "il y a 2 h", 30 → "il y a 1 j". */
export const formatAgo = (hours: number) =>
  hours < 1
    ? "à l'instant"
    : hours < 24
      ? `il y a ${hours} h`
      : `il y a ${Math.floor(hours / 24)} j`;
