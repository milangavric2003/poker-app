# Arhitektura

## Pregled

Jedna aplikacija sa **lobijem** iz koga korisnik bira igru. Svaka igra je zaseban
modul. Platforma podržava dve vrste igara:

| Vrsta | Gde radi logika | Kada |
|---|---|---|
| **server** | Backend (Fastify), a klijent dobija samo javni pogled | Skrivene informacije (karte protivnika), botovi, AI |
| **browser** | Samo frontend, bez backend modula | Arkadne igre u realnom vremenu (canvas), igre bez skrivenog stanja |

```
Browser                                   Backend (127.0.0.1:3001)
  /            → Lobby                      platform/app.ts  (origin, JSON, greške, no-store)
  /poker       → PokerGame (lazy)  ──HTTP──▶   /api/games/poker/*  → games/poker (plugin)
  /<browser-igra> → komponenta, bez API-ja
```

## Raspored fajlova

```
shared/platform/games.ts      GAME_CATALOG: id, naslov, opis, vrsta (jedini spisak igara)
shared/games/<id>/            ugovori igre (Zod šeme + tipovi)

backend/src/
  server.ts                   pokretanje procesa
  app.ts                      composition root: platforma + serverske igre
  platform/app.ts             createPlatformApp, ServerGameModule
  platform/errors.ts          sendError, platformErrorHandler
  games/poker/index.ts        pokerServerModule (ulaz modula)
  games/poker/...             engine, evaluator, bots, ai, agent, security, session, view, routes

frontend/src/
  main.tsx                    ulaz; učitava ui/theme.css
  App.tsx                     ljuska: ruta → lobi / igra / „nije pronađeno”
  platform/router.tsx         History API ruter (resolveRoute, navigate, Link)
  platform/registry.ts        GAME_COMPONENTS: lazy komponenta za svaki id iz kataloga
  platform/Lobby.tsx          lobi i stranica „igra nije pronađena”
  ui/                         zajednički UI kit: theme.css, GameHeader, PlayingCard (+ cards.css)
  games/poker/                PokerGame.tsx, api.ts, components/, poker.css
  games/snake/                browser igra: engine, arene, canvas, prodavnica (localStorage)
  games/blocks/               browser igra: padajući blokovi, engine sa vremenom kao ulazom

tests/platform/               testovi platforme (contract, ui, e2e)
tests/<id>/                   unit, contract, integration, ui, e2e, helpers
docs/games/<id>.md            pravila i API igre
```

Testovi se pronalaze po tipu foldera: `tests/**/{unit,contract,integration}` (node),
`tests/**/ui` (jsdom) i `tests/**/e2e` (Playwright).

## Pravila platforme

**Backend** (`backend/src/platform/app.ts`) važi za sve igre:

- Svaka serverska igra je enkapsulirani Fastify plugin pod `/api/games/<id>`. Hook-ovi
  i error handler-i igre ne utiču na druge igre.
- Odbija se zahtev sa `Origin` koji nije `http://127.0.0.1:5173` (400).
- `POST` na postojeću rutu mora imati `Content-Type: application/json` (415). Nepoznate
  putanje vraćaju 404.
- Telo je ograničeno na 16 KiB; ruta može postaviti manji `bodyLimit`.
- Sve greške imaju oblik `{ error: { code, message } }`, bez internih detalja.
- Svi odgovori imaju `cache-control: no-store`.

**Frontend:**

- Lobi ima filtere po oznakama iz kataloga (AI, ulog, žanr, telefon). Grupe se
  kombinuju sa AND, a izbor se čuva u URL-u (`/?ai=yes&genre=arcade`), pa ga
  dugme Nazad vraća. „Sa AI” znači AI model (LLM); lokalni botovi se računaju
  kao „bez AI”. Logika je u `platform/lobbyFilters.ts`.
- `/` je lobi, a `/<id>` je igra. Dev i preview server vraćaju `index.html` za svaku
  putanju, pa direktan link i refresh rade.
- Svaka igra je poseban lazy chunk, pa lobi ne preuzima kod igara.
- Igra na vrhu renderuje `GameHeader`, sa linkom nazad u lobi.
- Igra ne importuje kod druge igre. Ono što deli ide u `ui/` (izgled) ili
  `platform/` (navigacija i infrastruktura).

## Kako dodati novu igru

1. **Katalog.** Dodati unos u `GAME_CATALOG` (`shared/platform/games.ts`): `id`,
   `title`, `tagline`, `kind` i oznake za filter u lobiju: `ai` (`none`,
   `bots` ili `llm`), `wager` (`none` ili `chips`, uvek virtuelni žetoni),
   `controls` (`touch` znači da radi na telefonu) i `genre`.
2. **Frontend.** Napraviti `frontend/src/games/<id>/<Ime>Game.tsx`, koji na vrhu
   renderuje `<GameHeader title=... />`, i dodati ga u `GAME_COMPONENTS`
   (`platform/registry.ts`). TypeScript javlja grešku dok igra iz kataloga nema
   komponentu.
3. **Samo za `server` igre:**
   - napraviti `backend/src/games/<id>/index.ts` koji izvozi `ServerGameModule`
     (`{ id, register(scope) }`), sa rutama relativnim u odnosu na prefiks
     (npr. `scope.get('/state', ...)`);
   - dodati modul u listu u `backend/src/app.ts`;
   - ugovore staviti u `shared/games/<id>/`;
   - na klijentu koristiti `gameApiPrefix('<id>')` za URL-ove.
4. **Testovi** u `tests/<id>/...` i **opis pravila** u `docs/games/<id>.md`.

## Otvorene odluke

- **Zajednički novčanik.** Zmijica ima svoje poene i novčiće u `localStorage`
  (`retro-games:snake:v1`). Ako i druge igre dobiju valutu ili prodavnicu,
  izdvojiti novčanik u `frontend/src/platform` (ili na backend, ako zatreba
  zaštita od menjanja) i odluku zapisati u `docs/decisions/`. Valuta ostaje
  virtuelna, bez prave vrednosti.
- **AI kao zajednička usluga.** Gemini coordinator, usage metrike i security
  (`games/poker/ai`, `agent`, `security`) su sada deo pokera, jer koriste poker
  tipove. Ako i druge igre dobiju AI, izdvojiti generički deo u platformu i
  odluku zapisati u `docs/decisions/`.
- **`buildApp(pokerDeps)`** prima zavisnosti samo za poker (testovi i demo). Kada
  dođe druga serverska igra sa svojim zavisnostima, promeniti potpis u
  `buildApp({ poker, ... })`.
