import { PokerGame } from './games/poker/PokerGame';

/**
 * Platform shell. For now it renders the only registered game; the lobby that
 * lists all games will replace this direct mount (see docs/ARCHITECTURE.md).
 */
export function App() {
  return <PokerGame />;
}
