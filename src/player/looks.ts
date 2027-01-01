// The player looks offered to every user; the unfinished halo variant is not selectable.
import type { PlayerLook } from '../theme/types';

const PLAYER_LOOKS: readonly PlayerLook[] = ['classic', 'vinyl', 'beach', 'fireplace', 'frame', 'minimal'];
export const getPlayerLooks = (_lab?: boolean): readonly PlayerLook[] => PLAYER_LOOKS;
export const LOOK_NAME = {
  classic: 'settings.playerClassic',
  vinyl: 'settings.playerVinyl',
  halo: 'settings.playerHalo',
  beach: 'settings.playerBeach',
  fireplace: 'settings.playerFireplace',
  frame: 'settings.playerFrame',
  minimal: 'settings.playerMinimal',
} as const;
// Looks with a sideways layout of their own. With any other one the player keeps the phone upright
const SIDEWAYS: readonly PlayerLook[] = ['classic', 'vinyl', 'frame', 'minimal'];
export const turns = (look: PlayerLook) => SIDEWAYS.includes(look);
// the look that is really shown: a saved one this app does not offer counts as classic
export const lookOf = (look: PlayerLook | undefined, lab?: boolean): PlayerLook => (look && getPlayerLooks(lab).includes(look) ? look : 'classic');
