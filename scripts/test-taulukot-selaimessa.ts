/**
 * Taulukoiden vierityslaatikot oikeassa selaimessa (Playwright).
 *
 * Tilastotaulukot vierivät omassa laatikossaan (`.taulukko-vieritin`,
 * components/ui/stat-table.tsx ja components/kaaviot/keski-ika.tsx). Selain
 * näyttää vierityspalkin heti, kun sisältö ylittää laatikon pikselilläkin, ja
 * sellainen palkki on käyttäjälle turha ("scroll bar, jota ei voi juuri
 * käyttää", asiakaspalaute 2.12.2026, kahdesti samassa taulukossa):
 *  - pystysuunnan ylivuoto on aina virhe (taulukko ei vieri pystyyn)
 *  - varoitus, jos vaakasuunnan ylivuoto on alle 24 px: taulukko melkein
 *    mahtuu, ja palkilla voi vierittää vain muutaman pikselin
 *  - varoitus, jos taulukko mahtuu tietokoneen näytölle alle 24 px:n varalla:
 *    leveämpi fontin piirto (Windows, zoom, fonttikoko) tuo silloin palkin.
 * Vaakasuunta on varoitus, ei virhe: leveä taulukko (esim. 11 pelaajan avaus)
 * osuu jollain näytön leveydellä aina rajalle, joten se ratkaistaan
 * taulukkokohtaisesti. Uutta taulukkokomponenttia tehdessä varoituksia ei jätetä.
 * jsdom-pohjainen saavutettavuustesti ei näe asettelua, siksi oma testi.
 *
 * Ajo: käynnistä sivusto (`npm run dev`) ja
 *   npm run test:taulukot                         # http://localhost:3000
 *   BASE_URL=https://… npm run test:taulukot      # muu osoite (esim. livesivu)
 *   SIVUT="/jalkapalloarkisto/arvokisat" npm run test:taulukot
 *
 * Sivut: sitemapin jalkapalloarkiston osiosivut ja kustakin syvemmästä
 * sivutyypistä ensimmäinen. Leveydet 1280 px (tietokone) ja 390 px (puhelin).
 */
import { chromium, type Page } from "playwright";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LEVEYDET = [1280, 390];
/** Alle tämän ylivuoto on turha vierityspalkki, ja alle tämän vara on liian niukka. */
const RAJA = 24;

async function haeSivut(): Promise<string[]> {
  if (process.env.SIVUT) return process.env.SIVUT.split(",").map((p) => p.trim());
  const xml = await (await fetch(`${BASE_URL}/sitemap.xml`)).text();
  const polut = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]).pathname)
    .filter((p) => p.startsWith("/jalkapalloarkisto/"));
  const osiot = polut.filter((p) => p.split("/").length === 3);
  const syvemmat = new Map<string, string>();
  for (const p of polut.filter((p) => p.split("/").length > 3)) {
    const tyyppi = p.split("/").slice(0, 3).join("/");
    if (!syvemmat.has(tyyppi)) syvemmat.set(tyyppi, p);
  }
  return [...osiot, ...syvemmat.values()];
}

interface Mittaus {
  nimi: string;
  pystyYli: number;
  vaakaYli: number;
  vara: number;
}

async function mittaa(page: Page): Promise<Mittaus[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".taulukko-vieritin")].map((v) => {
      const taulukko = v.querySelector("table");
      let vara = 0;
      if (taulukko) {
        // Vähimmäisleveys: taulukko kapeimmillaan (min-content), verrattuna laatikon tilaan.
        const ennen = taulukko.style.width;
        taulukko.style.width = "1px";
        vara = v.clientWidth - taulukko.getBoundingClientRect().width;
        taulukko.style.width = ennen;
      }
      return {
        nimi: v.getAttribute("aria-label") ?? v.closest("section")?.id ?? "(nimetön)",
        pystyYli: v.scrollHeight - v.clientHeight,
        vaakaYli: v.scrollWidth - v.clientWidth,
        vara: Math.round(vara),
      };
    }),
  );
}

async function main() {
  const sivut = await haeSivut();
  console.log(`Tarkistetaan ${sivut.length} sivua osoitteessa ${BASE_URL}\n`);
  const selain = await chromium.launch();
  let virheita = 0;
  let varoituksia = 0;
  let taulukoita = 0;
  for (const leveys of LEVEYDET) {
    const page = await selain.newPage({ viewport: { width: leveys, height: 900 } });
    for (const polku of sivut) {
      const vastaus = await page.goto(`${BASE_URL}${polku}`, { waitUntil: "networkidle" });
      if (!vastaus || vastaus.status() >= 400) {
        console.log(`! ${polku}: HTTP ${vastaus?.status() ?? "?"}`);
        continue;
      }
      for (const m of await mittaa(page)) {
        taulukoita += 1;
        const kohde = `${leveys} px ${polku} – ${m.nimi}`;
        if (m.pystyYli > 0) {
          virheita += 1;
          console.log(`✗ ${kohde}: pystysuunnassa ${m.pystyYli} px ylivuotoa (turha pystyvierityspalkki)`);
        }
        if (m.vaakaYli > 0 && m.vaakaYli < RAJA) {
          varoituksia += 1;
          console.log(`! ${kohde}: vaakasuunnassa vain ${m.vaakaYli} px ylivuotoa (turha vierityspalkki)`);
        }
        if (leveys >= 1024 && m.vaakaYli === 0 && m.vara < RAJA) {
          varoituksia += 1;
          console.log(`! ${kohde}: mahtuu vain ${m.vara} px:n varalla, fontin pienikin ero tuo vierityspalkin`);
        }
      }
    }
    await page.close();
  }
  await selain.close();
  console.log(
    `\n${taulukoita} taulukkoa: ${virheita === 0 ? "ei turhia vierityspalkkeja" : `${virheita} virhettä`}` +
      (varoituksia > 0 ? `, ${varoituksia} varoitusta` : ""),
  );
  process.exit(virheita === 0 ? 0 : 1);
}

main().catch((virhe: unknown) => {
  console.error(virhe);
  process.exit(1);
});
