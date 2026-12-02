/**
 * Keski-ikätaulukko: maailmanmestarien keski-ikä tilastotaulukosta
 * tunnusluvuiksi ja palkeiksi (docs/decisions/003).
 *
 * Data on tavallinen Jalkapallotilasto, yksi rivi finaalia kohden (sarakkeet
 * Vuosi, Mestari, Keski-ikä ja valinnaisesti Valmentaja, Valmentajan ikä,
 * Kapteeni, Kapteenin ikä). Sihteeri lisää rivin Studion taulukkoeditorissa;
 * historian keskiarvo, nuorin, vanhin ja palkkien mittakaava lasketaan tässä.
 * Puhdasta laskentaa ilman Reactia, jotta sama koodi palvelee sivustoa,
 * Studion validointia ja testejä (scripts/test-keski-ika.ts).
 */

import { desimaali, type Ongelma, type Rivi, type Sarake } from "./sijoitushistoria";

export interface Henkilo {
  nimi: string;
  /** Ikä vuosina finaalipäivänä, tai null jos sitä ei ole kirjoitettu. */
  ika: number | null;
}

export interface Finaali {
  vuosi: number;
  mestari: string;
  /** Loppuottelun avauskokoonpanon keski-ikä vuosina. */
  keskiIka: number;
  valmentaja: Henkilo | null;
  kapteeni: Henkilo | null;
}

export interface KeskiIanTunnusluvut {
  keskiarvo: number;
  nuorin: Finaali;
  vanhin: Finaali;
  uusin: Finaali;
  /** Valmentajien ja kapteenien keskiarvo niistä riveistä, joilla ikä on; null jos ei yhtään. */
  valmentajienKeskiarvo: number | null;
  kapteenienKeskiarvo: number | null;
}

export interface KeskiIanSarakkeet {
  vuosi: string;
  mestari: string;
  keskiIka: string;
  valmentaja: string | null;
  valmentajanIka: string | null;
  kapteeni: string | null;
  kapteeninIka: string | null;
}

/** Sarakkeiden tunnistus avaimesta. Excel-tuonti muodostaa avaimen otsikosta ("Keski-ikä" → keski-ika). */
const AVAIMET = {
  vuosi: ["vuosi", "mm", "mm-kisat", "kisat", "finaali"],
  mestari: ["mestari", "maailmanmestari", "voittaja", "joukkue", "maa"],
  keskiIka: ["keski-ika", "keskiika", "keski-ika-v", "avauskokoonpanon-keski-ika", "pelaajien-keski-ika", "pelaaja-ka", "pelaaja", "ika"],
  valmentaja: ["valmentaja", "paavalmentaja"],
  valmentajanIka: ["valmentajan-ika", "paavalmentajan-ika", "valmentaja-ka"],
  kapteeni: ["kapteeni"],
  kapteeninIka: ["kapteenin-ika", "kapteeni-ka"],
} as const;

/** Rajat kirjoitusvirheiden kiinni saamiseksi (271 → 27,1), eivät tilastollisia rajoja. */
export const RAJAT = {
  keskiIka: [16, 40],
  valmentajanIka: [20, 90],
  kapteeninIka: [15, 50],
} as const;

function etsi(sarakkeet: Sarake[], avaimet: readonly string[], varatut: (string | null)[]): string | null {
  for (const avain of avaimet) {
    const osuma = sarakkeet.find((s) => s.key.toLowerCase() === avain && !varatut.includes(s.key));
    if (osuma) return osuma.key;
  }
  return null;
}

/**
 * Vuosi-, mestari- ja keski-ikäsarake (pakolliset) sekä valinnaiset valmentaja-
 * ja kapteenisarakkeet. Vuosi on oletuksena ensimmäinen ja mestari toinen sarake,
 * jos niitä ei tunnisteta nimestä.
 */
export function tunnistaKeskiIanSarakkeet(sarakkeet: Sarake[] | null | undefined): KeskiIanSarakkeet | null {
  const kaikki = sarakkeet ?? [];
  if (kaikki.length < 3) return null;
  const varatut: (string | null)[] = [];
  const ota = (avaimet: readonly string[]) => {
    const key = etsi(kaikki, avaimet, varatut);
    if (key) varatut.push(key);
    return key;
  };
  // Tarkimmat ensin: "valmentajan-ika" ei saa päätyä keski-iäksi.
  const valmentajanIka = ota(AVAIMET.valmentajanIka);
  const kapteeninIka = ota(AVAIMET.kapteeninIka);
  const vuosi = ota(AVAIMET.vuosi) ?? (varatut.includes(kaikki[0].key) ? null : kaikki[0].key);
  if (vuosi && !varatut.includes(vuosi)) varatut.push(vuosi);
  const keskiIka = ota(AVAIMET.keskiIka);
  const mestari = ota(AVAIMET.mestari) ?? (kaikki[1] && !varatut.includes(kaikki[1].key) ? kaikki[1].key : null);
  if (mestari) varatut.push(mestari);
  const valmentaja = ota(AVAIMET.valmentaja);
  const kapteeni = ota(AVAIMET.kapteeni);
  if (!vuosi || !mestari || !keskiIka) return null;
  return { vuosi, mestari, keskiIka, valmentaja, valmentajanIka, kapteeni, kapteeninIka };
}

/** "27,1", "27.1", "27" tai "27,1 v" → 27.1. Muuten null. */
export function jasennaIka(arvo: string | null | undefined): number | null {
  const teksti = (arvo ?? "").trim().replace(/\s*(v|vuotta|years?)\.?$/i, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d+)?$/.test(teksti)) return null;
  return Number(teksti);
}

function rajoissa(ika: number | null, [min, max]: readonly [number, number]): boolean {
  return ika !== null && ika >= min && ika <= max;
}

/** Nelinumeroinen vuosi 1900–2100, muuten null. */
export function jasennaVuosi(arvo: string | null | undefined): number | null {
  const teksti = (arvo ?? "").trim();
  if (!/^\d{4}$/.test(teksti)) return null;
  const vuosi = Number(teksti);
  return vuosi >= 1900 && vuosi <= 2100 ? vuosi : null;
}

function solu(rivi: Rivi, key: string | null): string {
  if (!key) return "";
  return (rivi.cells ?? []).find((c) => c.key === key)?.value?.trim() ?? "";
}

/**
 * Taulukon tarkistus Studiossa. Tyhjä rivi ohitetaan (editori lisää sellaisen
 * "Lisää rivi" -painikkeesta), muut tarkistetaan: vuosi, mestari ja keski-ikä
 * ovat pakollisia; valmentajan ja kapteenin ikä tarkistetaan, jos ne on kirjoitettu.
 */
export function tarkistaKeskiIka(sarakkeet: Sarake[] | null | undefined, rivit: Rivi[] | null | undefined): Ongelma[] {
  const s = tunnistaKeskiIanSarakkeet(sarakkeet);
  if (!s) {
    return [
      {
        rivi: null,
        taso: "virhe",
        viesti:
          "Keski-ikätaulukko tarvitsee sarakkeet Vuosi, Mestari ja Keski-ikä (ja halutessa Valmentaja, Valmentajan ikä, Kapteeni ja Kapteenin ikä). Nimeä sarakkeet otsikon ⋮-valikosta.",
      },
    ];
  }
  const ongelmat: Ongelma[] = [];
  const nahdyt = new Map<number, number>();
  let edellinen: number | null = null;
  let jarjestysVaroitettu = false;

  (rivit ?? []).forEach((rivi, i) => {
    const nro = i + 1;
    const arvot = Object.values(s).map((key) => solu(rivi, key));
    if (arvot.every((a) => !a)) return;

    const vuosiTeksti = solu(rivi, s.vuosi);
    const vuosi = jasennaVuosi(vuosiTeksti);
    if (vuosi === null) {
      ongelmat.push({
        rivi: nro,
        taso: "virhe",
        viesti: vuosiTeksti
          ? `Rivi ${nro}: vuosi "${vuosiTeksti}" ei kelpaa. Kirjoita finaalin vuosi neljällä numerolla, esim. 2030.`
          : `Rivi ${nro}: vuosi puuttuu. Kirjoita finaalin vuosi neljällä numerolla, esim. 2030.`,
      });
    }
    if (!solu(rivi, s.mestari)) {
      ongelmat.push({ rivi: nro, taso: "virhe", viesti: `Rivi ${nro}: mestari puuttuu. Kirjoita voittajamaa suomeksi, esim. Espanja.` });
    }
    const ikaTeksti = solu(rivi, s.keskiIka);
    if (!rajoissa(jasennaIka(ikaTeksti), RAJAT.keskiIka)) {
      ongelmat.push({
        rivi: nro,
        taso: "virhe",
        viesti: ikaTeksti
          ? `Rivi ${nro}: keski-ikä "${ikaTeksti}" ei kelpaa. Kirjoita vuosina yhdellä desimaalilla väliltä ${RAJAT.keskiIka[0]}–${RAJAT.keskiIka[1]}, esim. 27,1.`
          : `Rivi ${nro}: keski-ikä puuttuu. Kirjoita vuosina yhdellä desimaalilla, esim. 27,1.`,
      });
    }

    for (const [rooli, nimiKey, ikaKey, rajat] of [
      ["valmentajan", s.valmentaja, s.valmentajanIka, RAJAT.valmentajanIka],
      ["kapteenin", s.kapteeni, s.kapteeninIka, RAJAT.kapteeninIka],
    ] as const) {
      const nimi = solu(rivi, nimiKey);
      const ika = solu(rivi, ikaKey);
      if (ika && !rajoissa(jasennaIka(ika), rajat)) {
        ongelmat.push({
          rivi: nro,
          taso: "virhe",
          viesti: `Rivi ${nro}: ${rooli} ikä "${ika}" ei kelpaa. Kirjoita vuosina yhdellä desimaalilla väliltä ${rajat[0]}–${rajat[1]}, esim. 54,5.`,
        });
      } else if (nimiKey && ikaKey && nimi && !ika) {
        ongelmat.push({ rivi: nro, taso: "varoitus", viesti: `Rivi ${nro}: ${rooli} ikä puuttuu. Sivu näyttää silloin pelkän nimen.` });
      } else if (nimiKey && ikaKey && ika && !nimi) {
        ongelmat.push({ rivi: nro, taso: "varoitus", viesti: `Rivi ${nro}: ${rooli} nimi puuttuu, vaikka ikä on kirjoitettu.` });
      }
    }

    if (vuosi === null) return;
    const aiempi = nahdyt.get(vuosi);
    if (aiempi !== undefined) {
      ongelmat.push({
        rivi: nro,
        taso: "virhe",
        viesti: `Rivi ${nro}: vuosi ${vuosi} on jo rivillä ${aiempi}. Jokaisella finaalilla on vain yksi rivi; poista toinen.`,
      });
    } else {
      nahdyt.set(vuosi, nro);
    }
    if (edellinen !== null && vuosi < edellinen && !jarjestysVaroitettu) {
      jarjestysVaroitettu = true;
      ongelmat.push({
        rivi: nro,
        taso: "varoitus",
        viesti: `Rivi ${nro}: vuodet eivät ole aikajärjestyksessä. Sivu järjestää ne itse, mutta taulukko on helpompi lukea, kun uusin on lopussa.`,
      });
    }
    edellinen = vuosi;
  });

  if (nahdyt.size < 2 && ongelmat.length === 0) {
    ongelmat.push({ rivi: null, taso: "varoitus", viesti: "Keski-ikätaulukko tarvitsee vähintään kaksi finaalia." });
  }
  return ongelmat;
}

function henkilo(rivi: Rivi, nimiKey: string | null, ikaKey: string | null, rajat: readonly [number, number]): Henkilo | null {
  const nimi = solu(rivi, nimiKey);
  if (!nimi) return null;
  const ika = jasennaIka(solu(rivi, ikaKey));
  return { nimi, ika: rajoissa(ika, rajat) ? ika : null };
}

/**
 * Kelvolliset finaalit vuosijärjestyksessä. Virheellinen rivi ohitetaan;
 * saman vuoden riveistä viimeinen voittaa (Studion validointi estää tuplat).
 */
export function jasennaFinaalit(sarakkeet: Sarake[] | null | undefined, rivit: Rivi[] | null | undefined): Finaali[] {
  const s = tunnistaKeskiIanSarakkeet(sarakkeet);
  if (!s) return [];
  const vuosittain = new Map<number, Finaali>();
  for (const rivi of rivit ?? []) {
    const vuosi = jasennaVuosi(solu(rivi, s.vuosi));
    const mestari = solu(rivi, s.mestari);
    const keskiIka = jasennaIka(solu(rivi, s.keskiIka));
    if (vuosi === null || !mestari || keskiIka === null || !rajoissa(keskiIka, RAJAT.keskiIka)) continue;
    vuosittain.set(vuosi, {
      vuosi,
      mestari,
      keskiIka,
      valmentaja: henkilo(rivi, s.valmentaja, s.valmentajanIka, RAJAT.valmentajanIka),
      kapteeni: henkilo(rivi, s.kapteeni, s.kapteeninIka, RAJAT.kapteeninIka),
    });
  }
  return [...vuosittain.values()].sort((a, b) => a.vuosi - b.vuosi);
}

function keskiarvo(luvut: number[]): number | null {
  return luvut.length === 0 ? null : luvut.reduce((s, x) => s + x, 0) / luvut.length;
}

/** Historian keskiarvo, nuorin ja vanhin (aikaisin, jos sama ikä toistuu), uusin ja roolien keskiarvot. */
export function keskiIanTunnusluvut(finaalit: Finaali[]): KeskiIanTunnusluvut | null {
  if (finaalit.length === 0) return null;
  let nuorin = finaalit[0];
  let vanhin = finaalit[0];
  for (const f of finaalit) {
    if (f.keskiIka < nuorin.keskiIka) nuorin = f;
    if (f.keskiIka > vanhin.keskiIka) vanhin = f;
  }
  const iat = (valitse: (f: Finaali) => number | null | undefined) =>
    finaalit.map(valitse).filter((x): x is number => typeof x === "number");
  return {
    keskiarvo: keskiarvo(finaalit.map((f) => f.keskiIka))!,
    nuorin,
    vanhin,
    uusin: finaalit[finaalit.length - 1],
    valmentajienKeskiarvo: keskiarvo(iat((f) => f.valmentaja?.ika)),
    kapteenienKeskiarvo: keskiarvo(iat((f) => f.kapteeni?.ika)),
  };
}

/**
 * Palkkien mittakaava: suurin poikkeama keskiarvosta pyöristettynä ylös
 * puoleen vuoteen, jotta pisin palkki ei osu aivan reunaan. Vähintään 1 vuosi.
 */
export function poikkeamanMittakaava(finaalit: Finaali[], ka: number): number {
  const suurin = Math.max(0, ...finaalit.map((f) => Math.abs(f.keskiIka - ka)));
  return Math.max(1, Math.ceil((suurin + 0.05) * 2) / 2);
}

/** Etumerkillinen ero suomalaisittain: 3.2 → "+3,2", -1.8 → "−1,8", 0.02 → "±0,0". */
export function erotus(ero: number): string {
  const pyoristetty = Math.round(ero * 10) / 10;
  if (pyoristetty === 0) return "±0,0";
  return `${pyoristetty > 0 ? "+" : "−"}${desimaali(Math.abs(pyoristetty))}`;
}

/** Ero sanoin ruudunlukijalle: "3,2 vuotta keskiarvoa vanhempi". */
export function erotusSanoin(ero: number): string {
  const pyoristetty = Math.round(ero * 10) / 10;
  if (pyoristetty === 0) return "sama kuin keskiarvo";
  return `${desimaali(Math.abs(pyoristetty))} vuotta keskiarvoa ${pyoristetty > 0 ? "vanhempi" : "nuorempi"}`;
}

/** Tekstiyhteenveto ruudunlukijalle ja hakukoneille. */
export function keskiIanYhteenveto(finaalit: Finaali[], nimi: string): string {
  const t = keskiIanTunnusluvut(finaalit);
  if (!t) return "";
  return (
    `${nimi}: ${finaalit.length} MM-finaalia vuosina ${finaalit[0].vuosi}–${t.uusin.vuosi}. ` +
    `Historian keskiarvo ${desimaali(t.keskiarvo)} vuotta. ` +
    `Nuorin mestarijoukkue ${t.nuorin.mestari} ${t.nuorin.vuosi} (${desimaali(t.nuorin.keskiIka)} v), ` +
    `vanhin ${t.vanhin.mestari} ${t.vanhin.vuosi} (${desimaali(t.vanhin.keskiIka)} v). ` +
    `Uusin ${t.uusin.mestari} ${t.uusin.vuosi}: ${desimaali(t.uusin.keskiIka)} v.`
  );
}
