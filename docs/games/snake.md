# Zmijica

Retro zmija na LCD ekranu starog mobilnog telefona. Vrsta igre: **browser**.
Sva logika radi u browseru, nema backend modula, a napredak se čuva u
`localStorage`.

Ovaj dokument je izvor istine za pravila Zmijice. Izmena pravila menja i ovaj
dokument i testove (`tests/snake/`) u istom PR-u.

Izgled je originalan, u duhu telefona sa monohromnim ekranom: kućište, tastatura
i dot-matrix LCD. Ne koristimo tuđe nazive, logotipe ni grafiku.

## Meni

| Stavka | Šta radi |
|---|---|
| Nastavi | Vidi se samo dok je igra pauzirana |
| Nova igra | Počinje igru sa izabranim nivoom i vrstom igre |
| Nivo | 1–9 (podrazumevano 5) |
| Vrsta igre | Arena (vidi ispod) |
| Prodavnica | Zamena poena za novčiće, skinovi i pozadine |
| Rekordi | Najbolji rezultat po areni |
| Uputstvo | Kratka pravila i komande |

## Pravila

- Tabla ima 20 × 11 ćelija. Svaka ćelija se crta kao 4 × 4 LCD tačke.
- Zmija počinje sa dužinom 4 i kreće se jednu ćeliju po taktu. Ivice se
  „prelivaju”: kad izađe sa jedne strane, pojavljuje se na suprotnoj. Zidove
  postavlja arena.
- Okret za 180° se ignoriše. Dva brza okreta se pamte i izvršavaju redom, jedan po taktu.
- Udarac u zid ili u sopstveno telo završava igru. Ulazak u ćeliju iz koje rep
  upravo odlazi je dozvoljen.
- **Hrana** vredi `2 × nivo` poena, a zmija raste za jedan segment u sledećem taktu.
- **Buba** se pojavlja posle svake 5. hrane i zauzima dve ćelije. Nestaje posle
  24 takta. Vredi `nivo × (5 + ⌈preostali taktovi / 4⌉)`, dakle 5–11 × nivo, a
  zmija od nje ne raste. Traka pored rezultata pokazuje koliko je vremena ostalo.
- Brzina: takt traje `300 − (nivo − 1) × 28` ms (nivo 1: 300 ms, nivo 9: 76 ms).
- Ako zmija popuni svaku slobodnu ćeliju, igra se završava pobedom.

### Arene (vrste igre)

| Id | Naziv | Opis |
|---|---|---|
| `open` | Bez granica | Bez zidova |
| `box` | Kutija | Ivice su zid |
| `tunnel` | Tunel | Dva duga horizontalna zida, prolaz kroz ivice |
| `rooms` | Sobe | Četiri sobe spojene vratima |
| `corridors` | Hodnici | Vijugavi hodnici |

Testovi proveravaju da svaka arena ima start van zidova, bar 3 slobodna poteza
pravo i nijedan zatvoren deo table.

## Poeni, novčići i prodavnica

- Rezultat svake igre se dodaje na zbir **poena**. Ako se igra napusti (nova igra
  dok je pauzirana, odlazak sa stranice), njeni poeni se ipak upisuju.
- U prodavnici se **100 poena menja za 1 novčić** (¤), jedan po jedan ili sve odjednom.
- Novčićima se kupuju **skinovi** (izgled zmije) i **pozadine** (boja LCD-a i šara
  „ugašenih” tačaka). Kupljen predmet se odmah stavlja u upotrebu, a već kupljen
  se samo stavlja.
- Pri pregledu pozadina LCD odmah prikazuje izabranu boju, a pri pregledu
  skinova mali pregled zmije. Izlaskom bez kupovine vraća se ono što je bilo.

| Skin | Cena | Pozadina | Cena |
|---|---|---|---|
| Osnovna | 0 | Maslina | 0 |
| Šuplja | 3 | Led | 3 |
| Prugasta | 5 | Ćilibar | 5 |
| Šahovska | 8 | Papir | 8 |
| Lanac | 12 | Ruža | 12 |
| Zmaj | 20 | Noć | 15 |

Novčići su virtuelni i nemaju pravu vrednost. Za sada pripadaju samo Zmijici.
Zajednički novčanik za sve igre je otvorena odluka (vidi arhitekturu).

## Čuvanje napretka

Ključ `retro-games:snake:v1` u `localStorage`. Podaci se pri učitavanju proveravaju
Zod šemom. Neispravan zapis daje novi profil, a nepoznati ili nekupljeni predmeti
se ispravljaju. Pošto je sve u browseru, igrač može ručno da izmeni svoj napredak.
To je prihvatljivo dok nema naloga ni prave vrednosti.

## Komande

| Radnja | Tastatura | Telefon na ekranu | Dodir |
|---|---|---|---|
| Pravac | strelice, WASD, 2/4/6/8 | 2, 4, 6, 8 | prevlačenje po ekranu |
| Izaberi / pauza | Enter, razmak, 5 | leva soft tipka, 5 | dodir stavke |
| Nazad / pauza | Esc, Backspace | C | desna soft labela |

U meniju gore/dole pomera izbor, desno bira, a levo vraća nazad. Igra se sama
pauzira kada se tab sakrije. Na glavnom meniju desna labela „Lobi” vraća u lobi.

## Kod

`frontend/src/games/snake/`: `engine.ts` (pravila, bez DOM-a), `arenas.ts`,
`cosmetics.ts`, `progress.ts` (novčanik i čuvanje), `render.ts` (canvas),
`Phone.tsx` (kućište i LCD), `SnakeGame.tsx` (ekrani i petlja) i `snake.css`.
