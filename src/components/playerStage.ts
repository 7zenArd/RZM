import { useSyncExternalStore } from 'react';

// Two small facts about the player that only a few pieces of the app frame care about. They used to be state of Root in
// App.tsx, so every open and close of the player redrew the whole frame (docks, tabs, every open page) three more times
//  - up: the player is on screen, also while it is still shrinking back into the mini player (the docks stay hidden)
//  - ambientOff: the player covers everything, so the background effect behind it rests
type Stage = { up: boolean; ambientOff: boolean };
let stage: Stage = { up: false, ambientOff: false };
const listeners = new Set<() => void>();

export function setPlayerStage(next: Partial<Stage>) {
  const s = { ...stage, ...next };
  if (s.up === stage.up && s.ambientOff === stage.ambientOff) return;
  stage = s;
  listeners.forEach((l) => l());
}

// A suspended close animation must not leave a visible dock unable to receive touches.
// Check again at the deadline so reopening the player cannot be undone by an old timer.
export function schedulePlayerStageRecovery(isPlayerOpen: () => boolean) {
  return setTimeout(() => {
    if (!isPlayerOpen()) setPlayerStage({ up: false, ambientOff: false });
  }, 1500);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const usePlayerUp = () => useSyncExternalStore(subscribe, () => stage.up);
export const useAmbientOff = () => useSyncExternalStore(subscribe, () => stage.ambientOff);
