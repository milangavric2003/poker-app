# Retro Poker

No-Limit Texas Hold'em: jedan čovek protiv 1–5 botova, najviše šest mesta za stolom.
Vrsta igre: **server**. Backend vodi pravila i stanje u memoriji, a frontend
prikazuje samo ono što čovek sme da vidi.

Ovaj dokument je izvor istine za pravila pokera. Izmena pravila menja i ovaj
dokument i testove u istom PR-u. Istorijska, detaljnija verzija sa kursa je u
tagu `course-final` (`docs/GAME_SPEC.md`).

## Parametri

- 1–5 botova, podrazumevano 5. Mesta su uzastopna, čovek sedi na mestu 0, a prvi
  button je na čoveku.
- 1.000 žetona po učesniku, blindovi 5/10 bez rasta i bez ante-a. Najmanja jedinica
  je 1 žeton.
- Partija traje kroz više ruku i stackovi se prenose. Igrač bez žetona ispada.
  Partija se završava kada čovek ispadne (poraz) ili ostane jedini sa žetonima (pobeda).
- Nema rebuy-a, menjanja parametara usred partije, pravog novca ni multiplayera.

## Tok

```text
Nova partija → Button/blindovi → Deljenje → Pre-flop → Flop → Turn → River
  → Showdown → Obračun potova → Rezultat ruke → Eliminacija → Sledeća ruka / kraj
```

Kada ostane jedan nefoldovan igrač, ruka se odmah završava. Kada dalje ulaganje
nije moguće, preostale karte se dele automatski. Runda ulaganja se završava tek
kada su svi koji mogu da odlučuju odgovorili na poslednju promenu uloga (npr. BB
ima opciju posle limp-ova).

## Pravila

| ID | Pravilo |
|---|---|
| R1 | Špil od 52 karte, bez džokera. Svaki učesnik dobija dve privatne karte, bez duplikata. |
| R2 | Zajedničke karte se otkrivaju po 3–1–1. Pre svake grupe sagoreva se jedna skrivena karta. |
| R3 | Potezi idu u smeru kazaljke na satu. Pre-flop počinje posle BB, a kasnije posle button-a. Fold/all-in igrači se preskaču. |
| R4 | Check je moguć samo bez duga. Call doplaćuje dug do granice stacka. Fold odustaje od pota. |
| R5 | Bet je najmanje BB, a raise najmanje prethodni puni inkrement. Maksimum je stack. Broj raise-ova nije ograničen. Kraći all-in je dozvoljen. |
| R6 | All-in igrač zadržava pravo na odgovarajuće potove. Nepotvrđen višak se vraća. Žetoni se ne stvaraju niti gube. |
| R7 | Showdown poredi najboljih 5 od 7 karata. Jednake kombinacije dele pot, bez prednosti boje. |
| R8 | Eliminacija se utvrđuje posle raspodele svih potova. Svaka ruka koristi novo promešan špil. |

**Button i blindovi.** Važi dead-button pravilo: sledeći preživeli posle
prethodnog BB dobija BB. U heads-up igri button plaća SB, igra prvi pre-flop i
poslednji posle flop-a. Ako stack ne pokriva blind, igrač ulaže ostatak i
postaje all-in.

**Raise posle kratkog all-in-a.** Kraći all-in ne menja poslednji puni
inkrement. Pravo na ponovni raise prati se po igraču, prema ukupnom povećanju sa
kojim se igrač suočava. Primer: BB je 10; na flop-u A check, B all-in 4. C može
fold, call 4 ili raise na najmanje 14. Ako C call-uje, A nema pravo na raise. Ako
C raise-uje na 14, A može raise na najmanje 24.

**Potovi.** Svaki pot (glavni i side) deli se zasebno, samo nefoldovanim
učesnicima tog nivoa. Nedeljivi ostatak ide dobitnicima redom od prvog mesta levo
od button-a. Refund i isplata se izvršavaju tačno jednom.

**Evaluator.** A može biti najniža karta (A–2–3–4–5), ali straight ne može da se
„prelomi” preko A (npr. Q–K–A–2–3 nije straight). Kada board čini najbolju
kombinaciju, privatne karte ne menjaju podelu.

**Otkrivanje karata.** Na showdown-u svi otkrivaju karte (nema muck-a).
Foldovane karte i karte protivnika pri pobedi fold-om ostaju skrivene. Špil, burn
karte i seed se nikad ne šalju klijentu.

### Invarijante (proveravaju se testovima)

Nema duplikata karata ni negativnih ili razlomljenih žetona. Zbir stackova i
neisplaćenih doprinosa je konstantan. Nema poteza van reda. Refund i payout se ne
izvršavaju dvaput.

## Botovi

- Jedna jednostavna, deterministička lokalna strategija (`bots/strategy.ts`).
- Bot vidi samo svoje karte, javno stanje i legalne akcije.
- Svaki potez bota prolazi isti validator kao potez čoveka.
- Ako strategija ne uspe, bot bira check, a ako check nije legalan, fold.
- U testovima se špil i RNG bota (odvojen od mešanja špila) zamenjuju fixture-ima.

## HTTP API i ugovori

Šeme su u `shared/games/poker/contracts.ts`. Backend validira i oblik zahteva i
domenska pravila. Frontend validira odgovore pre prikaza.

Sve rute su pod prefiksom igre `/api/games/poker`.

| Ruta | Namena |
|---|---|
| `GET /game` | Trenutni `GameView` ili `null` |
| `POST /game` | Nova partija `{ botCount, aiMode }`; zahteva `If-None-Match: *` ili `If-Match: "<gameId>:<version>"` |
| `POST /game/actions` | Ljudska akcija sa `gameId`, `handId` i `expectedVersion` |
| `POST /game/next-hand` | Sledeća ruka posle rezultata |
| `POST /game/analysis` | AI analiza završene partije |
| `POST /game/coach`, `GET /game/coach/:runId` | Coaching run (start/status) |
| `GET /ai/usage`, `POST /ai/usage/reset` | AI usage metrike u memoriji |

- `amountTo` za bet/raise je **ukupan** ulog igrača u toj rundi posle akcije, a ne
  iznos doplate.
- Akcije se obrađuju serijski. Zastareo ili dupli zahtev dobija `409 STALE_STATE`
  i ne menja stanje.
- Nevalidan zahtev ne menja stanje, RNG ni istoriju.
- Greške imaju oblik `{ error: { code, message } }` sa stabilnim kodom.

Zajednička pravila (origin, JSON, `no-store`, oblik greške) primenjuje platforma
(vidi [arhitekturu](../ARCHITECTURE.md#pravila-platforme)).

## AI botovi, analiza i coaching

Sve AI funkcije su opcione i rade samo na backendu (Gemini, `@google/genai`).
Bez ključa igra radi potpuno offline.

- **AI režim botova.** Model predlaže potez, a backend proverava privatnost,
  verziju i legalnost kroz isti engine. Svaka greška vodi na lokalnu strategiju.
- **Analiza** završene partije: strukturisan obrazovni rezime.
- **Coaching agent** nad završenom partijom, read-only: najviše 2 modelska
  koraka, 1 izvršenje alata (`get_decision_evidence`), 4 provider pokušaja, 45 s
  po run-u i 15 s po pokušaju. Server validira predlog, argumente, rezultat alata
  i konačni odgovor.
- **Zaštita:** najviše 5 novih analysis/coaching startova u 60 s i najviše 2
  aktivna provider posla po backend procesu. Security događaji su sanitizovani i
  čuvaju se samo u memoriji.

Promenljive okruženja (`.env`, pogledati `.env.example`):

| Promenljiva | Podrazumevano / opseg |
|---|---|
| `GEMINI_API_KEY` | bez nje AI je isključen |
| `GEMINI_ENABLED` | `false` eksplicitno isključuje |
| `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` | `gemini-3.8-flash` / `gemini-3.5-flash-lite` |
| `GEMINI_MAX_ATTEMPTS` | 1–2, podrazumevano 2 |
| `GEMINI_BOT_TOTAL_MS` | 12000–35000, podrazumevano 12000 |
| `GEMINI_BOT_TIMEOUT_MS` | 250–min(30000, total − 1000), podrazumevano 5000 |
| `GEMINI_ANALYSIS_TIMEOUT_MS` | 250–29000, podrazumevano 12000 |
| `GEMINI_BACKOFF_MIN_MS` / `GEMINI_BACKOFF_MAX_MS` | 0–2000 (250) / do 5000 (750) |

Retry politika: 429, 408, timeout i mrežne greške ponavljaju isti model. 5xx
prelazi na fallback model. Neispravan ili nevalidan odgovor dobija jedan
korektivni pokušaj. Auth, config i safety greške se ne ponavljaju.

Ručne provere pravog providera (troše kvotu, samo sa `--live`):

```powershell
npm.cmd run diagnose:gemini -- --live
npm.cmd run smoke:gemini -- --live      # --bot-only za jedan poziv
npm.cmd run build; npm.cmd run smoke:coach -- --live
```

Automatski testovi koriste isključivo fake providere i presretnut HTTP.
