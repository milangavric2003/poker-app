# Arhitektura

## Cilj

Jedna aplikacija sa **lobijem** iz koga korisnik bira igru. Svaka igra je zaseban
modul. Platforma podržava dve vrste igara:

| Vrsta | Gde radi logika | Kada |
|---|---|---|
| **server** | Backend (Fastify), a klijent dobija samo javni pogled | Skrivene informacije (karte protivnika), botovi, AI |
| **browser** | Samo frontend, bez backend modula | Arkadne igre u realnom vremenu (canvas), igre bez skrivenog stanja |

## Raspored fajlova

```
backend/src/
  server.ts                 pokretanje procesa (127.0.0.1:3001)
  app.ts                    Fastify instanca, globalni hook-ovi, registracija igara
  games/poker/              ceo poker backend (vidi ispod)
frontend/src/
  main.tsx, validation.ts   ulaz; Zod jitless režim zbog CSP-a
  App.tsx                   ljuska platforme (sada direktno renderuje poker)
  styles.css                globalna tema + stilovi pokera (biće razdvojeni)
  games/poker/              PokerGame.tsx, api.ts, components/
shared/games/poker/         contracts.ts (Zod šeme/tipovi), ai-diagnostic.ts
scripts/poker/              Gemini dijagnostika i smoke skripte
tests/poker/                unit, contract, integration, ui, e2e, helpers
docs/games/poker.md         pravila i ugovori pokera
```

Testovi se pronalaze po tipu foldera, bez obzira na igru:
`tests/**/{unit,contract,integration}` (node), `tests/**/ui` (jsdom) i
`tests/**/e2e` (Playwright). Nova igra samo dodaje `tests/<id>/...`.

### Poker modul (`backend/src/games/poker/`)

| Folder/fajl | Uloga |
|---|---|
| `engine/`, `evaluator/` | Čista pravila: špil, ulaganje, potovi, pozicije, rang ruke |
| `bots/` | Lokalna deterministička strategija bota |
| `session.ts` | Stanje jedne partije u memoriji, serijalizacija akcija, AI tokovi |
| `view.ts` | Projekcija internog stanja u javni `GameView` |
| `routes.ts` | HTTP rute `/api/game/*` i `/api/ai/usage*` |
| `ai/` | Gemini provider, coordinator (retry/fallback), usage metrike |
| `agent/` | Ograničeni read-only coaching agent nad završenom partijom |
| `security/` | Rate limit, kapacitet providera, sanitizovani security događaji |

AI i security slojevi su sada deo pokera, jer direktno koriste poker tipove. Da li
će postati zajednička usluga platforme, odlučuje se kasnije (vidi plan).

## Stanje i plan

**Urađeno:**

- Repo je očišćen od materijala sa kursa (tag `course-final`).
- Aplikacija je u korenu repoa.
- Poker je izdvojen u modul `games/poker`, bez promene ponašanja i API-ja.

**Sledeće: izdvajanje platforme i lobi**

1. **Registar igara.** Uvesti zajednički opis igre:
   ```ts
   interface GameManifest {
     id: string;               // 'poker'
     title: string;
     kind: 'server' | 'browser';
   }
   ```
   Backend modul igre izvozi `register(app, deps)`. Frontend modul izvozi
   lazy-loaded komponentu igre.
2. **Rute po igri.** Prebaciti poker sa `/api/game/*` na
   `/api/games/poker/*` (Fastify `prefix`). Globalne provere iz `app.ts` (origin,
   JSON content-type, error handler) ostaju na nivou platforme i ne treba im
   spisak putanja.
3. **Lobi.** `App.tsx` dobija jednostavan router (hash ili History API, bez nove
   zavisnosti ako nije potrebna): `/` je lobi sa karticama igara, `/poker` je igra.
4. **UI kit.** Iz `styles.css` i poker komponenti izdvojiti zajedničku temu,
   dugmad, panele i `PlayingCard` u `frontend/src/ui/`.
5. **AI (posebna odluka).** Proceniti da li `ai/coordinator`, `usage` i `security`
   postaju generički servis platforme. Odluku zapisati u `docs/decisions/`.

Posle toga: prva nova igra.
