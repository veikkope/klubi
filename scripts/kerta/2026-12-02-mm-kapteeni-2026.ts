/**
 * Maailmanmestarien keski-ikä: vuoden 2026 kapteeniksi Rodri (docs/decisions/003).
 *
 * Sihteerin taulukossa (WCfinalwinners2026.ods) kapteenimerkintä C oli
 * Lamine Yamalilla, ja se vietiin taulukkoon 2.12.2026. Asiakas korjasi:
 * Espanjan kapteeni MM-finaalissa 19.7.2026 oli Rodri (s. 22.6.1996, 30,1 v,
 * syntymäaika samasta taulukosta). Korjattu myös data/mm-mestarien-keski-ika.tsv.
 *
 * Kohdennettu patch: vain rivin f2026 solut kapteeni ja kapteenin-ika, ja vain
 * jos niissä on yhä Lamine Yamal ja 19,0 (isän muokkaamaa ei kosketa).
 * Idempotentti. Ei vaadi deployta.
 *
 * Ajo:
 *   npx tsx scripts/kerta/2026-12-02-mm-kapteeni-2026.ts                     # development, kuivaharjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-kapteeni-2026.ts --vie               # development, kirjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-kapteeni-2026.ts --production        # production, kuivaharjoitus
 *   npx tsx scripts/kerta/2026-12-02-mm-kapteeni-2026.ts --production --vie  # varmuuskopio + kirjoitus
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

import { createClient } from "@sanity/client";

import { sanityWriteToken } from "../lib/sanity-token";

const ID = "jalkapalloTilasto-mm-mestarien-keski-ika";
const RIVI = "f2026";
const VANHA = { kapteeni: "Lamine Yamal", "kapteenin-ika": "19,0" } as const;
const UUSI = { kapteeni: "Rodri", "kapteenin-ika": "30,1" } as const;

interface Rivi {
  _key: string;
  cells?: { _key: string; key: string; value?: string }[];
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
  const luonnosHaku = `*[_id == $luonnos || _id in path("versions.**") && _id match $kaikki]._id`;
  const luonnosParametrit = { luonnos: `drafts.${ID}`, kaikki: `*${ID}` };

  const [doc, luonnokset] = await Promise.all([
    client.fetch<{ _rev: string; rows?: Rivi[] } | null>(`*[_id == $id][0]{ _rev, rows }`, { id: ID }),
    client.fetch<string[]>(luonnosHaku, luonnosParametrit),
  ]);
  if (!doc) {
    console.error(`Dataset ${dataset}: dokumenttia ${ID} ei löydy.`);
    process.exit(1);
  }
  if (luonnokset.length > 0) {
    console.error(`Julkaisemattomia luonnoksia tai versioita: ${luonnokset.join(", ")}. Julkaise tai hylkää ne Studiossa ja aja uudelleen.`);
    process.exit(1);
  }
  const rivi = doc.rows?.find((r) => r._key === RIVI);
  if (!rivi) {
    console.error(`Dataset ${dataset}: rivi ${RIVI} puuttuu (onko rivejä muokattu?). Korjaa kapteeni käsin Studiossa.`);
    process.exit(1);
  }

  console.log(`Dataset ${dataset}, ${ID}, rivi 2026:`);
  const aseta: Record<string, string> = {};
  for (const avain of Object.keys(UUSI) as (keyof typeof UUSI)[]) {
    const solu = rivi.cells?.find((c) => c.key === avain);
    if (solu?.value === UUSI[avain]) {
      console.log(`  = ${avain}: "${UUSI[avain]}" jo oikein`);
    } else if (solu?.value === VANHA[avain]) {
      console.log(`  ~ ${avain}: "${VANHA[avain]}" → "${UUSI[avain]}"`);
      aseta[`rows[_key=="${RIVI}"].cells[_key=="${solu._key}"].value`] = UUSI[avain];
    } else {
      console.log(`  ? ${avain}: "${solu?.value ?? "(puuttuu)"}" on muokattu, ei muuteta (tarkista Studiossa)`);
    }
  }

  if (Object.keys(aseta).length === 0) {
    console.log("\nEi tehtävää.");
    return;
  }
  if (!vie) {
    console.log(
      `\nKuivaharjoitus: mitään ei kirjoitettu. Kirjoita: npx tsx scripts/kerta/2026-12-02-mm-kapteeni-2026.ts ${dataset === "production" ? "--production " : ""}--vie`,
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
    const myohaiset = await client.fetch<string[]>(luonnosHaku, luonnosParametrit);
    if (myohaiset.length > 0) {
      console.error(`Julkaisemattomia luonnoksia tai versioita: ${myohaiset.join(", ")}. Mitään ei kirjoitettu.`);
      process.exit(1);
    }
  }

  await client.patch(ID).ifRevisionId(doc._rev).set(aseta).commit({ visibility: "sync" });
  console.log(`\n✓ Vuoden 2026 kapteeni korjattu (${dataset}, ${Object.keys(aseta).length} solua).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
