/**
 * Maailmanmestarien keski-ikä taulukoksi (docs/decisions/003): luo
 * `data/mm-mestarien-keski-ika.tsv`:stä (sihteerin WCfinalwinners2026.ods,
 * yksi rivi finaalia kohden) uuden arvokisatilaston, jossa kuvaaja
 * "keski-ika" on päällä. Taulukko näkyy Arvokisat-sivun MM-kisat-osiossa
 * mitalitaulukon jälkeen (osoite alkaa "mm-", lib/arvokisaosiot.ts).
 *
 * Samalla vanha versio pois MM-mitalitaulukon Lisätiedoista: väliotsikko
 * "Maailmanmestarien keski-ikä", sen selite ("… 27,5 vuotta") ja Excelistä
 * tehty pylväskaaviokuva (1930–2022). Lohkot poistetaan vain, jos ne ovat yhä
 * migraation jäljiltä (avain ja sisältö täsmäävät); isän muokkaamaa ei kosketa.
 *
 * Idempotentti: taulukko luodaan createIfNotExists-kutsulla, eikä olemassa
 * olevaan taulukkoon kosketa.
 *
 * Ajo:
 *   npx tsx scripts/kerta/2026-12-02-mm-keski-ika.ts                         # development, kuivaharjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-keski-ika.ts --vie                   # development, kirjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-keski-ika.ts --production            # production, kuivaharjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-keski-ika.ts --production --vie      # varmuuskopio + kirjoitus
 *
 * Productioniin vasta, kun koodi (kuvaaja "keski-ika") on deployattu.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { createClient } from "@sanity/client";

import { jasennaFinaalit, keskiIanTunnusluvut, tarkistaKeskiIka } from "../../lib/keski-ika";
import { sanityWriteToken } from "../lib/sanity-token";

const UUSI = "jalkapalloTilasto-mm-mestarien-keski-ika";
const MITALISTIT = "jalkapalloTilasto-mm-kisojen-mitalistit";

/** Vanhan version lohkot mitalitaulukon Lisätiedoissa (avain → tunniste sisällöstä). */
const VANHAT_LOHKOT: Record<string, (lohko: Lohko) => boolean> = {
  kaavioOtsikko: (l) => l._type === "block" && l.teksti === "Maailmanmestarien keski-ikä",
  kaavioSelite: (l) => l._type === "block" && (l.teksti ?? "").startsWith("Loppuottelun avauskokoonpanon keski-ikä kisoittain."),
  kaavioKuva: (l) => l._type === "imageWithAlt" && l.asset?._ref === "image-7ef9540d86262675676d00dc1c61c0620f683b12-923x469-png",
};

const OTSIKOT = ["Vuosi", "Mestari", "Keski-ikä", "Valmentaja", "Valmentajan ikä", "Kapteeni", "Kapteenin ikä"];
const SARAKKEET = [
  { _key: "vuosi", key: "vuosi", label: "Vuosi", type: "year" },
  { _key: "mestari", key: "mestari", label: "Mestari", type: "text" },
  { _key: "keski-ika", key: "keski-ika", label: "Keski-ikä", type: "text" },
  { _key: "valmentaja", key: "valmentaja", label: "Valmentaja", type: "text" },
  { _key: "valmentajan-ika", key: "valmentajan-ika", label: "Valmentajan ikä", type: "text" },
  { _key: "kapteeni", key: "kapteeni", label: "Kapteeni", type: "text" },
  { _key: "kapteenin-ika", key: "kapteenin-ika", label: "Kapteenin ikä", type: "text" },
];

interface Lohko {
  _key: string;
  _type: string;
  asset?: { _ref?: string };
  teksti?: string;
}

function lueTsv() {
  const [otsikko, ...rivit] = readFileSync("data/mm-mestarien-keski-ika.tsv", "utf8").trim().split("\n");
  if (otsikko !== OTSIKOT.join("\t")) throw new Error(`data/mm-mestarien-keski-ika.tsv: odottamaton otsikkorivi "${otsikko}"`);
  return rivit.map((r) => {
    const arvot = r.split("\t").map((s) => s.trim());
    const vuosi = arvot[0];
    return {
      _key: `f${vuosi}`,
      // Tyhjä solu jätetään pois kuten muissakin tuonneissa.
      cells: SARAKKEET.flatMap((s, i) => (arvot[i] ? [{ _key: s.key, key: s.key, value: arvot[i] }] : [])),
    };
  });
}

async function main() {
  const vie = process.argv.includes("--vie");
  const dataset = process.argv.includes("--production") ? "production" : "development";
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const token = sanityWriteToken();
  if (!projectId || !token) {
    console.error("NEXT_PUBLIC_SANITY_PROJECT_ID tai kirjoitustoken puuttuu (.env.local tai npx sanity login).");
    process.exit(1);
  }
  const client = createClient({ projectId, dataset, apiVersion: "2025-08-15", token, useCdn: false, perspective: "raw" });

  const rivit = lueTsv();
  const ongelmat = tarkistaKeskiIka(SARAKKEET, rivit);
  if (ongelmat.length > 0) {
    console.error("data/mm-mestarien-keski-ika.tsv ei kelpaa:\n" + ongelmat.map((o) => `  ${o.viesti}`).join("\n"));
    process.exit(1);
  }
  const t = keskiIanTunnusluvut(jasennaFinaalit(SARAKKEET, rivit))!;
  console.log(
    `Lähde: ${rivit.length} finaalia, keskiarvo ${t.keskiarvo.toFixed(1)}, ` +
      `nuorin ${t.nuorin.mestari} ${t.nuorin.vuosi}, vanhin ${t.vanhin.mestari} ${t.vanhin.vuosi}, uusin ${t.uusin.mestari} ${t.uusin.vuosi}`,
  );

  const luonnosIdt = [`drafts.${UUSI}`, `drafts.${MITALISTIT}`];
  // Luonnokset ja julkaisuversiot (Releases): kumpikin julkaisisi myöhemmin tämän muutoksen yli.
  const luonnosHaku = `*[_id in $ids || _id in path("versions.**") && (_id match $u || _id match $m)]._id`;
  const luonnosParametrit = { ids: luonnosIdt, u: `*${UUSI}`, m: `*${MITALISTIT}` };
  const [uusiOn, mitalistit, luonnokset, samaOsoite] = await Promise.all([
    client.fetch<boolean>(`defined(*[_id == $id][0]._id)`, { id: UUSI }),
    client.fetch<{ _rev: string; lisatiedot?: Lohko[] } | null>(
      `*[_id == $id][0]{ _rev, lisatiedot[]{ _key, _type, asset, "teksti": pt::text(@) } }`,
      { id: MITALISTIT },
    ),
    client.fetch<string[]>(luonnosHaku, luonnosParametrit),
    // createIfNotExists vertaa vain _id:tä: käsin tehty taulukko samalla osoitteella näkyisi sivulla kahdesti.
    client.fetch<string[]>(`*[_type == "jalkapalloTilasto" && slug.current == $slug && !(_id in [$id, "drafts." + $id])]._id`, { slug: "mm-mestarien-keski-ika", id: UUSI }),
  ]);
  if (luonnokset.length > 0) {
    console.error(`Julkaisemattomia luonnoksia: ${luonnokset.join(", ")}. Julkaise tai hylkää ne Studiossa ja aja uudelleen.`);
    process.exit(1);
  }

  console.log(`\nDataset ${dataset}:`);
  const uusi = {
    _id: UUSI,
    _type: "jalkapalloTilasto",
    title: "Maailmanmestarien keski-ikä",
    slug: { _type: "slug", current: "mm-mestarien-keski-ika" },
    category: "arvokisa",
    tiivistelma:
      "Loppuottelun avauskokoonpanon keski-ikä jokaisessa MM-finaalissa vuodesta 1930 sekä mestarijoukkueen päävalmentajan ja kapteenin ikä finaalipäivänä.",
    kaavio: "keski-ika",
    columns: SARAKKEET,
    rows: rivit,
    paivitetty: "2026-12-02",
  };
  if (uusiOn) {
    console.log(`  = ${UUSI} on jo olemassa, ei kosketa`);
  } else {
    console.log(`  + ${UUSI}: "${uusi.title}", ${SARAKKEET.length} saraketta, ${rivit.length} riviä, kuvaaja keski-ika`);
  }

  const poistettavat: string[] = [];
  if (!mitalistit) {
    console.log(`  ? ${MITALISTIT} puuttuu: vanhaa kuvaa ei poisteta`);
  } else {
    for (const [avain, tunnista] of Object.entries(VANHAT_LOHKOT)) {
      const lohko = mitalistit.lisatiedot?.find((l) => l._key === avain);
      if (!lohko) {
        console.log(`  = ${MITALISTIT}: lohko ${avain} on jo poistettu`);
      } else if (!tunnista(lohko)) {
        console.log(`  ? ${MITALISTIT}: lohkoa ${avain} on muokattu, ei poisteta (tarkista käsin Studiossa)`);
      } else {
        console.log(`  - ${MITALISTIT} Lisätiedoista: ${avain} (${lohko._type}${lohko.teksti ? `: "${lohko.teksti.slice(0, 50)}"` : ""})`);
        poistettavat.push(avain);
      }
    }
  }
  const lisatiedotTyhjenee =
    !!mitalistit?.lisatiedot && poistettavat.length > 0 && mitalistit.lisatiedot.every((l) => poistettavat.includes(l._key));

  const muutoksia = (uusiOn ? 0 : 1) + poistettavat.length;
  if (muutoksia === 0) {
    console.log("\nEi tehtävää.");
    return;
  }
  if (!vie) {
    console.log(
      `\nKuivaharjoitus: mitään ei kirjoitettu. Kirjoita: npx tsx scripts/kerta/2026-12-02-mm-keski-ika.ts ${dataset === "production" ? "--production " : ""}--vie`,
    );
    return;
  }

  if (dataset === "production") {
    console.log("\nVarmuuskopio productionista");
    const tulos = spawnSync("npm", ["run", "backup"], { stdio: "inherit", shell: process.platform === "win32" });
    if (tulos.status !== 0) {
      console.error("Varmuuskopio epäonnistui: mitään ei kirjoitettu.");
      process.exit(1);
    }
  }

  // Uudelleen juuri ennen kirjoitusta: varmuuskopion aikana avattu luonnos
  // julkaisisi myöhemmin tämän muutoksen yli (ifRevisionId suojaa vain julkaistua).
  const myohaiset = await client.fetch<string[]>(luonnosHaku, luonnosParametrit);
  if (myohaiset.length > 0) {
    console.error(`Julkaisemattomia luonnoksia tai versioita: ${myohaiset.join(", ")}. Mitään ei kirjoitettu.`);
    process.exit(1);
  }

  const tx = client.transaction();
  if (!uusiOn) tx.createIfNotExists(uusi);
  if (mitalistit && poistettavat.length > 0) {
    tx.patch(MITALISTIT, (p) =>
      p.ifRevisionId(mitalistit._rev).unset(lisatiedotTyhjenee ? ["lisatiedot"] : poistettavat.map((k) => `lisatiedot[_key=="${k}"]`)),
    );
  }
  await tx.commit({ visibility: "sync" });
  console.log(`\n✓ Maailmanmestarien keski-ikä päivitetty (${dataset}, ${muutoksia} muutosta).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
