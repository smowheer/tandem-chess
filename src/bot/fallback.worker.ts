import { chooseMove } from './fallback';

self.onmessage = ({ data }) => {
  self.postMessage({ id: data.id, move: chooseMove(data.position, data.depth, data.budget) });
};
