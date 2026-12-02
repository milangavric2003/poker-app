import { Link } from '../platform/router';

/** Title bar every game renders at the top; links back to the lobby. */
export function GameHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return <header className="titlebar">
    <div className="titlebar-brand">
      <Link to="/" className="lobby-link" aria-label="Nazad u lobi">◀ Lobi</Link>
      <h1>{title}</h1>
    </div>
    {subtitle && <span>{subtitle}</span>}
  </header>;
}
