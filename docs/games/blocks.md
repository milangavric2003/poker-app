# Blokovi

Padajući blokovi: komadi od četiri kocke padaju u bunar 10 × 20, a pun red
nestaje. Vrsta igre: **browser**. Sva logika radi u browseru, nema backend
modula, a podešavanja i rekordi se čuvaju u `localStorage`.

Ovaj dokument je izvor istine za pravila Blokova. Izmena pravila menja i ovaj
dokument i testove (`tests/blocks/`) u istom PR-u.

Igra je naša verzija poznatog žanra. Ime, boje, izgled i modovi su naši. Ne
koristimo tuđe nazive, grafiku ni muziku.

## Meni

| Stavka | Šta radi |
|---|---|
| Nova igra | Počinje igru sa izabranim modom i početnim nivoom |
| Mod | Vrsta igre (vidi ispod) |
| Početni nivo | 1–15 |
| Senka komada | Prikaz mesta gde će komad pasti (uključeno ili isključeno) |
| Rekordi | Najbolji rezultat po modu |
| Kontrole | Kratak spisak komandi |

Pauza nudi Nastavi, Nova igra i Glavni meni. Igra se sama pauzira kada prozor
izgubi fokus ili se tab sakrije.

## Modovi

| Id | Naziv | Cilj | Rekord |
|---|---|---|---|
| `marathon` | Klasično | Bez kraja, brzina raste | najviše poena |
| `sprint` | Trka 40 | Očisti 40 linija | najbrže vreme |
| `timed` | 2 minuta | Što više poena za 120 s | najviše poena |
| `cleanup` | Čišćenje | Na dnu je 8 redova sivog smeća sa po jednom rupom; ukloni sve | najbrže vreme |

Rekord vremenskog moda važi samo ako je cilj dostignut. Igra prekinuta preko
pauze ne upisuje rezultat.

## Pravila

- **Bunar:** 10 kolona × 20 vidljivih redova, plus 2 skrivena reda iznad, u kojima
  se komadi pojavljuju.
- **Komadi:** sedam oblika od po četiri kocke. Redosled se izvlači iz „vreće”
  sa svih sedam oblika u nasumičnom redu. Kad se vreća isprazni, puni se ponovo.
  Zato se svaki oblik javlja tačno jednom u svakih sedam komada. Vide se
  sledeća tri komada.
- **Okretanje:** u smeru kazaljke ili suprotno. Ako okret ne staje, pokušava se
  redom: mesto, korak levo, desno, gore, dva levo, dva desno, pa dijagonalno
  gore. Kvadrat se ne okreće.
- **Pad:** pauza između redova je `1000 × (0,8 − (nivo − 1) × 0,007)^(nivo − 1)` ms
  (nivo 1: 1 s), najmanje jedan frejm. Brži pad je 20 puta brži.
- **Zaključavanje:** komad koji leži na steku zaključava se posle 500 ms.
  Pomeranje ili okret na steku vraća tajmer na nulu, najviše 15 puta. Kad komad
  dođe niže nego ranije, pravo na 15 vraćanja se obnavlja.
- **Čuvanje:** trenutni komad se ostavlja sa strane, a uzima se sačuvani ili
  sledeći. Dozvoljeno je jednom po komadu.
- **Kraj igre:** novi komad nema mesta, ili se komad zaključa potpuno iznad
  vidljivog dela.
- **Nivo** raste za 1 na svakih 10 linija, počevši od izabranog početnog nivoa.

### Poeni

| Događaj | Poeni |
|---|---|
| 1 / 2 / 3 / 4 linije odjednom | 100 / 300 / 500 / 800 × nivo |
| Kombo (brisanje linija u uzastopnim komadima) | + 50 × kombo × nivo |
| Čist sto (posle brisanja nema nijedne kocke) | + 1000 × nivo |
| Brži pad | 1 po redu |
| Spusti odmah | 2 po redu |

Kombo je 0 pri prvom brisanju u nizu, 1 pri drugom i tako dalje. Komad koji ne
obriše liniju prekida niz.

## Komande

| Radnja | Tastatura | Dodirni tasteri | Gest na tabli |
|---|---|---|---|
| Levo / desno | ← → ili A D (drži za ponavljanje) | ◀ ▶ | prevlačenje levo/desno |
| Brži pad | ↓ ili S (drži) | ▼ (drži) | prevlačenje nadole |
| Spusti odmah | razmak | ⤓ | brz potez nadole |
| Okreni | ↑, X ili W | ⟳ | tap |
| Okreni nazad | Z ili Q | ⟲ | — |
| Čuvaj | C ili Shift | Čuvaj | brz potez nagore |
| Pauza | Esc ili P | ❚❚ | — |

Držanje levo/desno ponavlja pomeranje posle 150 ms, zatim svakih 40 ms. U
menijima rade strelice, Enter, Esc, točkić miša i klik.

## Čuvanje napretka

Ključ `retro-games:blocks:v1` u `localStorage`: izabrani mod, početni nivo,
senka, rekord po modu (poeni, linije, vreme) i broj odigranih igara. Pri
učitavanju podatke proverava Zod šema. Neispravan zapis daje podrazumevane
vrednosti, a nepoznati modovi se odbacuju.

## Kod

`frontend/src/games/blocks/`:
- `pieces.ts`: oblici, rotacije i vreća;
- `modes.ts`;
- `engine.ts`: pravila, bez DOM-a; vreme ulazi kroz `tick(state, dtMs)`;
- `progress.ts`;
- `render.ts`: canvas;
- `BlocksGame.tsx`: meni, petlja, tastatura i dodir;
- `blocks.css`.
