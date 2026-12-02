# 001: Platforma, rute i lobi

Datum: 2026-12-02 · Status: usvojeno

## Kontekst

Retro Poker je bio jedina igra: rute `/api/game/*`, jedan ekran, jedna CSS datoteka.
Projekat prerasta u kolekciju igara sa zajedničkim lobijem. Neke igre su
serverske (poker), a neke će raditi samo u browseru.

## Odluka

- **Jedan katalog** (`shared/platform/games.ts`) je izvor istine o igrama. Čitaju
  ga backend (prefiks API-ja) i frontend (lobi).
- **API po igri:** `/api/games/<id>/*`. Svaka serverska igra je enkapsulirani
  Fastify plugin. Zajednička pravila (origin, JSON, oblik greške, `no-store`,
  limit veličine) su u platformi. Poker rute su prebačene sa `/api/game/*` na
  `/api/games/poker/game/*`, a AI usage sa `/api/ai/usage*` na
  `/api/games/poker/ai/usage*`, jer metrike za sada pripadaju pokeru.
- **Frontend ruter bez nove zavisnosti:** History API (`/`, `/<id>`) sa malim
  `Link`/`navigate` slojem. Vite dev/preview već imaju SPA fallback.
- **Lazy učitavanje** komponenti igara (`React.lazy`), tako da lobi ostane lagan.
- **UI kit** (`frontend/src/ui`) dobija temu, `GameHeader` i `PlayingCard`. Stilovi
  specifični za igru ostaju u folderu igre.

## Posledice

- Stari URL-ovi (`/api/game`) vraćaju 404. Nema spoljnih klijenata, pa nema ni
  potrebe za kompatibilnošću.
- E2E testovi pokera otvaraju `/poker` umesto `/`.
- Testovi koji su kačili poker rute na prazan Fastify sada koriste
  `createPlatformApp([pokerModuleForSession(session)])`, pa proveravaju i
  pravila platforme.
- React Router ili sličnu biblioteku uvesti tek ako zatrebaju ugnježdene rute ili
  parametri.
