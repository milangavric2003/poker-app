# Retro Games — instrukcije za coding agente

Ova uputstva važe za sve coding agente (Codex, Claude Code i druge) i za ljude u timu.

## Projekat

Retro Games je lokalna kolekcija retro mini igara u browseru sa zajedničkim lobijem.
Tim čine dva člana, Vedran i Milan. Projekat više nije vezan za kurs: istorija sa
kursa je u tagu `course-final` i ne treba je otvarati niti ažurirati.

Stack: TypeScript svuda, React 19 + Vite (frontend), Fastify 5 (backend), Zod
(ugovori i runtime validacija), Vitest + Testing Library, Playwright.

Dokumentaciju i poruke za korisnika piši na srpskom latinicom. Identifikatori,
komentari u kodu i commit poruke mogu biti na engleskom.

## Struktura i granice

Pre veće izmene pročitaj [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Ukratko:

- Spisak igara je `GAME_CATALOG` u `shared/platform/games.ts`. Lobi je na `/`,
  igra na `/<id>`, a API serverske igre na `/api/games/<id>/*`.
- Svaka igra živi u `games/<id>/`, i to u `backend/src`, `frontend/src`,
  `shared/games`, `tests` i po potrebi `scripts`. Koraci za novu igru su u
  arhitekturi („Kako dodati novu igru”).
- Igra ne importuje kod druge igre. Zajednički kod ide u platformu
  (`backend/src/platform`, `frontend/src/platform`) ili u UI kit (`frontend/src/ui`).
- Pravila koja važe za ceo API (origin, JSON, oblik greške, `no-store`) žive samo
  u `backend/src/platform/app.ts`; igra ih ne ponavlja.
- Pravila igre (engine) su čist TypeScript, nezavisan od HTTP-a, React-a i AI-ja.
- Server-authoritative igre (npr. poker): backend je jedini autoritet nad stanjem,
  a klijent dobija samo javni pogled (`*View`), bez skrivenih podataka.
- Client-only igre (npr. arkadne): logika radi u browseru i nema backend modul.
- Frontend ne sme da importuje iz `backend/` (lint pravilo).
- Svi servisi slušaju samo na `127.0.0.1`. Nema naloga, baze, deploymenta ni pravog
  novca, osim ako tim izričito ne odluči drugačije.
- AI ključevi postoje samo u backend procesu i nikad ne idu u browser, logove ni testove.

Pravila i ugovori pokera su u [docs/games/poker.md](docs/games/poker.md).

## Način rada

Proces je namerno lagan:

1. **Grana + PR.** Radi na grani (`feature/...`, `fix/...`, `refactor/...`). Drugi
   član pregleda PR pre merge-a u `main`. CI mora biti zelen.
2. **Testovi uz promenu ponašanja.** Za pravila igre, validaciju i bagove prvo
   napiši test koji pada, pa popravi. Za UI je dovoljan UI ili E2E test za glavni
   tok. Ne slabi postojeće assertion-e da bi izmena prošla.
3. **Dokument igre je izvor istine** za njena pravila. Ako menjaš pravilo, ažuriraj
   `docs/games/<id>.md` u istom PR-u.
4. **Odluke.** Veća arhitektonska odluka (npr. kako se deli AI između igara) dobija
   kratak zapis u `docs/decisions/NNN-naslov.md`: kontekst, odluka, posledice.
5. Nema obaveznih evidence fajlova, build promptova ni AI usage logova.

Pre predaje PR-a pokreni:

```powershell
npm.cmd run typecheck; npm.cmd run lint; npm.cmd test
npm.cmd run test:e2e   # kad menjaš UI, rute ili tok igre
```

Na Windowsu pokreći komande iz `D:\...`, a ne iz `d:\...` (pogledati README).

## Za agente

- Pre izmene pročitaj samo relevantan kod, test i dokument igre. Ne menjaj fajlove
  van zadatka.
- Ne navodi da su testovi prošli ako ih nisi pokrenuo. Prijavi šta nije provereno.
- Bez live AI poziva u testovima: koristi postojeće fake providere
  (`tests/poker/helpers/fake-ai-provider.ts`). Live provere pokreće čovek ručno.
- Ne commituj `.env`, ključeve, `dist/` ni `node_modules/`.
