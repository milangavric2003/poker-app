import { GAME_CATALOG, type GameKind } from '../../../shared/platform/games';
import { Link } from './router';

const kindLabel: Record<GameKind, string> = {
  server: 'Lokalni server',
  browser: 'U browseru',
};

export function Lobby() {
  return <div className="app-shell lobby">
    <header className="lobby-header">
      <h1>RETRO GAMES</h1>
      <p>Izaberi igru.</p>
    </header>
    <ul className="lobby-grid" aria-label="Igre">
      {GAME_CATALOG.map(game => <li key={game.id}>
        <Link to={`/${game.id}`} className="lobby-card">
          <span className="lobby-card-title">{game.title}</span>
          <span className="lobby-card-tagline">{game.tagline}</span>
          <span className="lobby-card-kind">{kindLabel[game.kind]}</span>
        </Link>
      </li>)}
    </ul>
  </div>;
}

export function NotFound() {
  return <div className="app-shell lobby">
    <header className="lobby-header">
      <h1>RETRO GAMES</h1>
      <p role="alert">Igra nije pronađena.</p>
    </header>
    <Link to="/" className="lobby-link">◀ Nazad u lobi</Link>
  </div>;
}
