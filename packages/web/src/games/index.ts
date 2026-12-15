import type { ComponentType } from 'react';
import { ShampooBoard } from './ShampooBoard';
import { BombBoard } from './BombBoard';
import { ErsBoard } from './ErsBoard';
import { SpeedBoard } from './SpeedBoard';
import { HorseBoard } from './HorseBoard';
import { EightsBoard } from './EightsBoard';
import { RainbowBoard } from './RainbowBoard';
import { FlipCupBoard } from './FlipCupBoard';
import { TeamRpsBoard } from './TeamRpsBoard';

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
  horse: HorseBoard as ComponentType<BoardProps>,
  eights: EightsBoard as ComponentType<BoardProps>,
  rainbow: RainbowBoard as ComponentType<BoardProps>,
  flipcup: FlipCupBoard as ComponentType<BoardProps>,
  teamrps: TeamRpsBoard as ComponentType<BoardProps>,
};
