import type { ComponentType } from 'react';
import { ShampooBoard } from './ShampooBoard';
import { BombBoard } from './BombBoard';
import { ErsBoard } from './ErsBoard';
import { SpeedBoard } from './SpeedBoard';

export interface BoardProps {
  view: any;
  send: (action: unknown) => void;
}

// Adding a game's UI: one line here.
export const boards: Record<string, ComponentType<BoardProps>> = {
  shampoo: ShampooBoard as ComponentType<BoardProps>,
  bomb: BombBoard as ComponentType<BoardProps>,
  ers: ErsBoard as ComponentType<BoardProps>,
  speed: SpeedBoard as ComponentType<BoardProps>,
  superspeed: SpeedBoard as ComponentType<BoardProps>,
};
