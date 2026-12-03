# Retro Games

Lokalna kolekcija retro mini igara u browseru, sa jednim zajedničkim lobijem.

| Igra | Putanja | Opis |
|---|---|---|
| Retro Poker | `/poker` | No-Limit Texas Hold'em, jedan igrač protiv 1–5 botova ([pravila](docs/games/poker.md)) |
| Zmijica | `/snake` | Zmija na ekranu starog telefona, sa prodavnicom modernih skinova i svetova ([pravila](docs/games/snake.md)) |
| Blokovi | `/blocks` | Padajući blokovi: četiri moda, rekordi, igra se i dodirom ([pravila](docs/games/blocks.md)) |

Lobi ima filtere po AI-u, ulogu, žanru i podršci za telefon. Nove igre se dodaju kao zasebni moduli, prema uputstvu
[„Kako dodati novu igru”](docs/ARCHITECTURE.md#kako-dodati-novu-igru).

> Projekat je nastao kao Retro Poker u okviru kursa. Završno stanje sa kursa
> sačuvano je pod Git tagom `course-final` (`git checkout course-final`).

## Pokretanje

Potrebni su Node 24 i npm 11. Iz korena repozitorijuma:

```powershell
npm.cmd ci
npm.cmd run dev
```

- Lobi: http://127.0.0.1:5173/ (poker: `/poker`, zmijica: `/snake`, blokovi: `/blocks`)
- Backend API: http://127.0.0.1:3001/api/games/<igra>/...

Oba servisa slušaju samo na loopback adresi, a portovi su fiksni. Dev servere
gasite sa Ctrl+C.

## Komande

| Komanda | Namena |
|---|---|
| `npm run dev` | Frontend (Vite) i backend (Fastify) u watch režimu |
| `npm test` | Unit, contract, integration i UI testovi (Vitest) |
| `npm run test:e2e` | Build, pa Playwright E2E (`npx playwright install chromium` pri prvom pokretanju) |
| `npm run typecheck` | TypeScript provera frontenda i backenda |
| `npm run lint` | ESLint |
| `npm run build` | Izlaz u `dist/frontend` i `dist/server` |
| `npm run start` / `npm run preview` | Pokretanje izgrađenog backenda / frontenda |

Fokusirano pokretanje: `npm test -- tests/poker/unit/pots.test.ts` ili
`npm run test:e2e -- tests/poker/e2e/play-hand.spec.ts`.

> **Windows napomena:** pokrećite komande iz putanje sa velikim slovom diska
> (`D:\...`). Ako je radni direktorijum `d:\...` (što se dešava kad VS Code
> otvori folder malim slovom), Vitest učita sebe dvaput i svi testovi padnu sa
> „failed to find the runner”. Rešenje je `cd D:\retro_games\poker-app` pre
> pokretanja.

## Struktura

```
shared/platform/      katalog igara (GAME_CATALOG)
backend/src/          server.ts, app.ts, platform/ + games/<igra>/
frontend/src/         App.tsx (ljuska), platform/ (ruter, lobi), ui/ (UI kit) + games/<igra>/
shared/games/<igra>/  ugovori (Zod šeme) koje dele frontend i backend
scripts/<igra>/       pomoćne CLI skripte
tests/platform/, tests/<igra>/   unit, contract, integration, ui, e2e, helpers
docs/                 arhitektura, odluke (decisions/) i opis svake igre
```

## Retro Poker: AI (opciono)

Poker može koristiti Gemini za AI botove, analizu partije i coaching. Bez ključa
sve radi offline: botovi koriste lokalnu strategiju, a analiza i coaching su
nedostupni. Ključ postoji samo u backend procesu i nikad se ne šalje browseru.

1. Kopirati `.env.example` u `.env` i upisati `GEMINI_API_KEY` (`.env` je u `.gitignore`).
2. Restartovati `npm run dev`.

Sve promenljive (modeli, timeout-i, retry) i ograničenja opisani su u
[docs/games/poker.md](docs/games/poker.md#ai-botovi-analiza-i-coaching).
Skripte za ručnu proveru pravog providera (`diagnose:gemini`, `smoke:gemini`,
`smoke:coach`) bez `--live` ne šalju nijedan mrežni zahtev.

`npm run demo:security` pokreće production build sa fake AI providerom, za
ručni pregled bez ključa.

## Ograničenja

Aplikacija je lokalna i namenjena jednom korisniku. Stanje je samo u memoriji, pa
restart backenda briše partiju. Nema naloga, baze, multiplayera ni deploymenta.
Pre izlaganja van lokalne mašine potrebni su identitet korisnika, deljeni limiti
između procesa i trajni log.
