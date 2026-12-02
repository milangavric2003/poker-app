import { useState } from 'react';
import { GAME_CATALOG, type GameKind, type GameManifest } from '../../../shared/platform/games';
import {
  AI_BADGES, GENRE_LABELS, NO_FILTERS, filtersToSearch, matchesFilters, parseFilters, type LobbyFilters,
} from './lobbyFilters';
import { Link } from './router';

const kindLabel: Record<GameKind, string> = {
  server: 'Lokalni server',
  browser: 'U browseru',
};

function badges(game: GameManifest): string[] {
  const ai = AI_BADGES[game.ai];
  return [
    GENRE_LABELS[game.genre],
    ...(ai ? [ai] : []),
    ...(game.wager === 'chips' ? ['Žetoni'] : []),
    ...(game.controls.includes('touch') ? ['Telefon'] : []),
  ];
}

function FilterGroup<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return <div className="lobby-filter-group" role="group" aria-label={label}>
    <span className="lobby-filter-label" aria-hidden="true">{label}</span>
    {options.map(([option, text]) => <button key={option} type="button" className="lobby-chip"
      aria-pressed={value === option} onClick={() => onChange(option)}>{text}</button>)}
  </div>;
}

export function Lobby() {
  const [filters, setFilters] = useState<LobbyFilters>(() => parseFilters(window.location.search));
  const games = GAME_CATALOG.filter(game => matchesFilters(game, filters));
  const genres = [...new Set(GAME_CATALOG.map(game => game.genre))];
  const active = filtersToSearch(filters) !== '';

  function update(change: Partial<LobbyFilters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    // Keep filters in the URL so Back from a game returns to the same view.
    window.history.replaceState(window.history.state, '', `/${filtersToSearch(next)}`);
  }

  return <div className="app-shell lobby">
    <header className="lobby-header">
      <h1>RETRO GAMES</h1>
      <p>Izaberi igru.</p>
    </header>
    <section className="lobby-filters" aria-label="Filteri">
      <FilterGroup label="AI" value={filters.ai} onChange={ai => update({ ai })}
        options={[['all', 'Sve'], ['yes', 'Sa AI'], ['no', 'Bez AI']]} />
      <FilterGroup label="Ulog" value={filters.wager} onChange={wager => update({ wager })}
        options={[['all', 'Sve'], ['chips', 'Žetoni'], ['none', 'Bez uloga']]} />
      <FilterGroup label="Žanr" value={filters.genre} onChange={genre => update({ genre })}
        options={[['all', 'Svi'], ...genres.map(genre => [genre, GENRE_LABELS[genre]] as const)]} />
      <div className="lobby-filter-group" role="group" aria-label="Uređaj">
        <button type="button" className="lobby-chip" aria-pressed={filters.phone}
          onClick={() => update({ phone: !filters.phone })}>Za telefon</button>
        {active && <button type="button" className="lobby-chip lobby-chip-reset"
          onClick={() => update(NO_FILTERS)}>Poništi filtere</button>}
      </div>
    </section>
    <p className="lobby-count" aria-live="polite">
      {games.length === GAME_CATALOG.length
        ? `Igara: ${games.length}`
        : `Prikazano ${games.length} od ${GAME_CATALOG.length}`}
    </p>
    {games.length === 0
      ? <p className="empty">Nijedna igra ne odgovara filterima.</p>
      : <ul className="lobby-grid" aria-label="Igre">
        {games.map(game => <li key={game.id}>
          <Link to={`/${game.id}`} className="lobby-card">
            <span className="lobby-card-title">{game.title}</span>
            <span className="lobby-card-tagline">{game.tagline}</span>
            <span className="lobby-card-badges">
              {badges(game).map(badge => <span key={badge} className="lobby-badge">{badge}</span>)}
              <span className="lobby-card-kind">{kindLabel[game.kind]}</span>
            </span>
          </Link>
        </li>)}
      </ul>}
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
