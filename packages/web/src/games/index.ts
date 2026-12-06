import type { ComponentType } from 'react';
import { ShampooBoard } from './ShampooBoard';

export interface BoardProps {
  view: any;
  send: (action: unknown) => void;
}

// Adding a game's UI: one line here.
export const boards: Record<string, ComponentType<BoardProps>> = {
  shampoo: ShampooBoard as ComponentType<BoardProps>,
};
