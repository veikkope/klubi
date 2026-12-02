/**
 * Maailmanmestarien keski-iän laskenta ja Studion tarkistus (lib/keski-ika.ts,
 * docs/decisions/003).
 *
 * Säännöt:
 *  - keskiarvo, nuorin, vanhin ja uusin lasketaan taulukon riveistä (ei käsin
 *    kirjoitettua "27,5 vuotta" -tekstiä)
 *  - lähdedata data/mm-mestarien-keski-ika.tsv vastaa sihteerin taulukkoa
 *    (WCfinalwinners2026.ods, välilehti Kuva): 23 finaalia, keskiarvo 27,5
 *  - vuosi nelinumeroinen ja vain kerran, keski-ikä 16–40 (pilkku tai piste),
 *    valmentajan ja kapteenin ikä tarkistetaan, jos ne on kirjoitettu
 *  - Excel-tuonnin otsikot (Keski-ikä, Valmentajan ikä …) tunnistetaan, eikä
 *    "Valmentajan ikä" sekoitu keski-ikään
 *  - virheellinen rivi ohitetaan sivulla, joten yksi kirjoitusvirhe ei kaada sivua
 *  - kuvaajan valinta näkyy arvokisatilastoissa ja käynnistää tarkistuksen
 *
 * Ajo: npm run test:keski-ika
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  erotus,
  erotusSanoin,
  jasennaFinaalit,
  jasennaIka,
  keskiIanTunnusluvut,
  keskiIanYhteenveto,
  poikkeamanMittakaava,
  tarkistaKeskiIka,
  tunnistaKeskiIanSarakkeet,
} from "../lib/keski-ika";
import type { Rivi, Sarake } from "../lib/sijoitushistoria";
import { slugify } from "../lib/slugify";

let ok = 0;
function test(nimi: string, fn: () => void) {
  fn();
  ok += 1;
  console.log(`✓ ${nimi}`);
}

const OTSIKOT = ["Vuosi", "Mestari", "Keski-ikä", "Valmentaja", "Valmentajan ikä", "Kapteeni", "Kapteenin ikä"];
/** Sarakkeet kuten Excel-tuonti ne muodostaa otsikosta. */
const SARAKKEET: Sarake[] = OTSIKOT.map((label) => ({ key: slugify(label), label, type: "text" }));

function rivi(...arvot: string[]): Rivi {
  return { cells: arvot.map((value, i) => ({ key: SARAKKEET[i].key, value })) };
}

function lueTsv(): Rivi[] {
  const [otsikko, ...rivit] = readFileSync("data/mm-mestarien-keski-ika.tsv", "utf8").trim().split("\n");
  assert.deepEqual(otsikko.split("\t"), OTSIKOT, "data/mm-mestarien-keski-ika.tsv: otsikkorivi");
  return rivit.map((r) => rivi(...r.split("\t")));
}

test("Excel-otsikot tunnistetaan, ikäsarakkeet eivät sekoitu keski-ikään", () => {
  assert.deepEqual(tunnistaKeskiIanSarakkeet(SARAKKEET), {
    vuosi: "vuosi",
    mestari: "mestari",
    keskiIka: "keski-ika",
    valmentaja: "valmentaja",
    valmentajanIka: "valmentajan-ika",
    kapteeni: "kapteeni",
    kapteeninIka: "kapteenin-ika",
  });
  // Vain pakolliset, ikäsarake ennen mestaria ja eri nimellä.
  assert.deepEqual(
    tunnistaKeskiIanSarakkeet([
      { key: "vuosi" },
      { key: "pelaaja-ka" },
      { key: "maailmanmestari" },
    ]),
    { vuosi: "vuosi", mestari: "maailmanmestari", keskiIka: "pelaaja-ka", valmentaja: null, valmentajanIka: null, kapteeni: null, kapteeninIka: null },
  );
  assert.equal(tunnistaKeskiIanSarakkeet([{ key: "vuosi" }, { key: "mestari" }, { key: "hopea" }]), null);
  assert.equal(tunnistaKeskiIanSarakkeet([{ key: "vuosi" }, { key: "keski-ika" }]), null);
});

test("ikä: pilkku, piste ja yksikkö kelpaavat, teksti ei", () => {
  assert.equal(jasennaIka("27,1"), 27.1);
  assert.equal(jasennaIka("27.1"), 27.1);
  assert.equal(jasennaIka(" 27 "), 27);
  assert.equal(jasennaIka("27,1 v"), 27.1);
  assert.equal(jasennaIka("noin 27"), null);
  assert.equal(jasennaIka(""), null);
  assert.equal(jasennaIka(null), null);
});

test("lähdedata: 23 finaalia, luvut kuten sihteerin taulukossa", () => {
  const rivit = lueTsv();
  assert.deepEqual(tarkistaKeskiIka(SARAKKEET, rivit), [], "lähdedatassa ei saa olla virheitä eikä varoituksia");
  const finaalit = jasennaFinaalit(SARAKKEET, rivit);
  assert.equal(finaalit.length, 23);
  assert.equal(finaalit[0].vuosi, 1930);
  const t = keskiIanTunnusluvut(finaalit)!;
  assert.equal(t.keskiarvo.toFixed(1), "27.5");
  assert.deepEqual([t.nuorin.vuosi, t.nuorin.mestari, t.nuorin.keskiIka], [1978, "Argentiina", 25.7]);
  assert.deepEqual([t.vanhin.vuosi, t.vanhin.mestari, t.vanhin.keskiIka], [1962, "Brasilia", 30.7]);
  assert.deepEqual([t.uusin.vuosi, t.uusin.mestari], [2026, "Espanja"]);
  // Mestarien nimet samassa muodossa kuin MM-mitalitaulukossa.
  assert.deepEqual(
    [...new Set(finaalit.map((f) => f.mestari))].sort(),
    ["Argentiina", "Brasilia", "Englanti", "Espanja", "Italia", "Länsi-Saksa", "Ranska", "Saksa", "Uruguay"],
  );
  // Jokaisella finaalilla valmentaja ja kapteeni ikineen.
  for (const f of finaalit) {
    assert.ok(f.valmentaja?.ika && f.kapteeni?.ika, `${f.vuosi}: valmentaja tai kapteeni puuttuu`);
  }
  // Vuoden 2026 valmentaja: lähteeseen oli kopioitunut Argentiinan Scaloni.
  assert.notEqual(finaalit.at(-1)!.valmentaja!.nimi, "Lionel Scaloni");
  // Vuoden 2026 kapteeni: lähteessä C-merkintä oli Lamine Yamalilla, asiakas korjasi Rodriksi.
  assert.deepEqual(finaalit.at(-1)!.kapteeni, { nimi: "Rodri", ika: 30.1 });
  assert.match(keskiIanYhteenveto(finaalit, "Maailmanmestarien keski-ikä"), /23 MM-finaalia vuosina 1930–2026\. Historian keskiarvo 27,5 vuotta/);
});

test("sivu järjestää vuodet ja ohittaa virheellisen rivin", () => {
  const finaalit = jasennaFinaalit(SARAKKEET, [
    rivi("2022", "Argentiina", "28,4"),
    rivi("1930", "Uruguay", "27,0"),
    rivi("2026", "Espanja", "271"),
    rivi("", "", ""),
  ]);
  assert.deepEqual(finaalit.map((f) => f.vuosi), [1930, 2022]);
  assert.equal(finaalit[0].valmentaja, null);
});

test("Studio: virheet estävät julkaisun ja kertovat oikean muodon", () => {
  const viestit = tarkistaKeskiIka(SARAKKEET, [
    rivi("2022", "Argentiina", "28,4", "Lionel Scaloni", "44,6", "Lionel Messi", "35,5"),
    rivi("2022", "Espanja", "271"),
    rivi("30", "", "27"),
    rivi("2030", "Brasilia", "27,2", "X", "500"),
    rivi("", "", "", "", "", "", ""),
  ]).filter((o) => o.taso === "virhe").map((o) => o.viesti);
  assert.deepEqual(viestit, [
    'Rivi 2: keski-ikä "271" ei kelpaa. Kirjoita vuosina yhdellä desimaalilla väliltä 16–40, esim. 27,1.',
    "Rivi 2: vuosi 2022 on jo rivillä 1. Jokaisella finaalilla on vain yksi rivi; poista toinen.",
    'Rivi 3: vuosi "30" ei kelpaa. Kirjoita finaalin vuosi neljällä numerolla, esim. 2030.',
    "Rivi 3: mestari puuttuu. Kirjoita voittajamaa suomeksi, esim. Espanja.",
    'Rivi 4: valmentajan ikä "500" ei kelpaa. Kirjoita vuosina yhdellä desimaalilla väliltä 20–90, esim. 54,5.',
  ]);
});

test("Studio: varoitukset eivät estä julkaisua", () => {
  const ongelmat = tarkistaKeskiIka(SARAKKEET, [
    rivi("2026", "Espanja", "27,1", "Luis de la Fuente", ""),
    rivi("2022", "Argentiina", "28,4", "", "", "", "35,5"),
  ]);
  assert.ok(ongelmat.every((o) => o.taso === "varoitus"));
  assert.deepEqual(
    ongelmat.map((o) => o.viesti),
    [
      "Rivi 1: valmentajan ikä puuttuu. Sivu näyttää silloin pelkän nimen.",
      "Rivi 2: kapteenin nimi puuttuu, vaikka ikä on kirjoitettu.",
      "Rivi 2: vuodet eivät ole aikajärjestyksessä. Sivu järjestää ne itse, mutta taulukko on helpompi lukea, kun uusin on lopussa.",
    ],
  );
  assert.equal(tarkistaKeskiIka([{ key: "vuosi" }, { key: "mestari" }, { key: "hopea" }], [])[0].taso, "virhe");
});

test("palkkien mittakaava ja ero keskiarvoon suomalaisittain", () => {
  const finaalit = jasennaFinaalit(SARAKKEET, lueTsv());
  const t = keskiIanTunnusluvut(finaalit)!;
  // Suurin poikkeama 1962: 30,7 − 27,5 = 3,2 → mittakaava 3,5, pisin palkki ei osu reunaan.
  assert.equal(poikkeamanMittakaava(finaalit, t.keskiarvo), 3.5);
  assert.equal(poikkeamanMittakaava([], 27), 1);
  assert.equal(erotus(3.2), "+3,2");
  assert.equal(erotus(-1.84), "−1,8");
  assert.equal(erotus(0.02), "±0,0");
  assert.equal(erotusSanoin(-0.4), "0,4 vuotta keskiarvoa nuorempi");
  assert.equal(erotusSanoin(0), "sama kuin keskiarvo");
});

test("skeema: kuvaaja valittavissa arvokisatilastossa ja tarkistus kytketty", () => {
  const skeema = readFileSync("sanity/schemas/documents/jalkapalloTilasto.ts", "utf8");
  assert.match(skeema, /value: "keski-ika"/);
  assert.match(skeema, /"keski-ika": tarkistaKeskiIka/);
  assert.match(skeema, /document\?\.category !== "arvokisa"/);
});

test("taulukko ei vieri pystyyn (turha pystyvierityspalkki, palaute 2.12.2026)", () => {
  // Keskiarvoviiva jatkuu 1 px rivin yli; alarivillä se toi 1 px ylivuodon ja
  // pystypalkin. Selaintesti: npm run test:taulukot.
  const komponentti = readFileSync("components/kaaviot/keski-ika.tsx", "utf8");
  assert.match(komponentti, /taulukko-vieritin[^"]*overflow-y-hidden/);
  assert.match(komponentti, /<Keskiviiva viimeinen \/>/);
});

test("jokainen taulukkoja hakeva kysely tuo kuvaajan valinnan", () => {
  // 2.12.2026: Arvokisat-sivun kysely ei hakenut kaavio-kenttää, joten
  // keski-ikätaulukko näkyi tavallisena taulukkona.
  for (const tiedosto of ["sanity/lib/queries/arkisto.ts", "sanity/lib/queries/arkisto-laajennus.ts"]) {
    const lahde = readFileSync(tiedosto, "utf8");
    const taulukot = lahde.match(/^\s*rows\[\]\{ cells\[\]\{ key, value \} \},$/gm) ?? [];
    const kaaviot = lahde.match(/^\s*kaavio,$/gm) ?? [];
    assert.ok(taulukot.length > 0, `${tiedosto}: ei taulukkoprojektioita`);
    assert.equal(kaaviot.length, taulukot.length, `${tiedosto}: jokaiseen rows-projektioon kuuluu myös kaavio`);
  }
});

console.log(`\n${ok} testiä läpi.`);
