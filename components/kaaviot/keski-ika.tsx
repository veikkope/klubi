import { cn } from "@/lib/cn";
import {
  erotus,
  erotusSanoin,
  keskiIanTunnusluvut,
  keskiIanYhteenveto,
  poikkeamanMittakaava,
  type Finaali,
  type Henkilo,
} from "@/lib/keski-ika";
import { desimaali } from "@/lib/sijoitushistoria";

import { Tunnusluku } from "./sijoitushistoria";

/**
 * Keski-ikätaulukko (maailmanmestarien keski-ikä, docs/decisions/003).
 *
 * Korvaa Excelistä tehdyn pylväskaaviokuvan: tunnusluvut ylhäällä ja
 * taulukko, jonka jokaisella rivillä on palkki. Palkki kertoo eron historian
 * keskiarvoon (pystyviiva): oikealle keskiarvoa vanhempi, vasemmalle nuorempi.
 * Kaikki lasketaan taulukon riveistä, joten sihteeri lisää finaalin jälkeen
 * vain yhden rivin. Palvelinkomponentti ilman JavaScriptiä; data on oikeaa
 * HTML-taulukkoa (WCAG, GEO), palkit ovat koristetta (aria-hidden) ja ero on
 * myös tekstinä.
 *
 * Taulukko käyttää samaa vierityskehystä kuin StatTable (`.taulukko-*`,
 * globals.css): kapealla näytöllä vuosi pysyy paikallaan ja valmentaja- ja
 * kapteenisarakkeet vierivät näkyviin.
 */

const kiinnitetty = "taulukko-kiinnitetty sticky left-0 z-[1] bg-inherit";
const solu = "border-b border-border px-2 sm:px-3 group-last/rivi:border-b-0 group-hover/rivi:bg-surface-strong";
const otsikkosolu = "whitespace-nowrap border-b border-border px-2 py-3 font-medium text-foreground sm:px-3";

function Merkki({ tyyppi }: { tyyppi: "nuorin" | "vanhin" }) {
  return (
    <span
      className={cn(
        "sr-only rounded-xs align-[1px] text-[11px] font-semibold uppercase tracking-[0.08em] sm:not-sr-only sm:ml-2 sm:inline-block sm:px-1.5 sm:py-0.5",
        tyyppi === "nuorin" ? "bg-brass-tint text-brass-tint-text" : "bg-blue-tint text-navy",
      )}
    >
      {tyyppi === "nuorin" ? "Nuorin" : "Vanhin"}
    </span>
  );
}

/**
 * Keskiarvon pystyviiva: ulottuu solun koko korkeudelle, joten riveistä muodostuu
 * yhtenäinen viiva. Rivien välissä se jatkuu 1 px rivin alareunan yli, mutta ei
 * alarivillä: siellä yli jatkuva viiva toi taulukkoon pystyvierityspalkin.
 */
function Keskiviiva({ viimeinen = false }: { viimeinen?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("absolute top-0 left-1/2 w-px bg-border-strong", viimeinen ? "bottom-0" : "-bottom-px")}
    />
  );
}

function Palkki({ ero, mittakaava }: { ero: number; mittakaava: number }) {
  const leveys = Math.min(50, (Math.abs(ero) / mittakaava) * 50);
  const vanhempi = ero >= 0;
  return (
    <span aria-hidden="true" className="relative block h-11 min-w-24 flex-1 sm:min-w-24">
      <Keskiviiva />
      {leveys > 0 && (
        <span
          className={cn(
            "absolute top-1/2 h-3 -translate-y-1/2",
            vanhempi ? "left-1/2 rounded-r-[3px] bg-navy" : "right-1/2 rounded-l-[3px] bg-brass",
          )}
          style={{ width: `${leveys}%` }}
        />
      )}
    </span>
  );
}

function HenkiloSolu({ henkilo }: { henkilo: Henkilo | null }) {
  if (!henkilo) return <span className="text-muted-soft">–</span>;
  return (
    <>
      {henkilo.nimi}
      {henkilo.ika !== null && (
        <span className="ml-1.5 tabular-nums text-muted-soft">
          {desimaali(henkilo.ika)}
          <span aria-hidden="true"> v</span>
          <span className="sr-only"> vuotta</span>
        </span>
      )}
    </>
  );
}

function Selite({ vari, children }: { vari: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={cn("inline-block h-2.5 w-5 rounded-[2px]", vari)} />
      {children}
    </span>
  );
}

export function KeskiIka({
  finaalit,
  nimi,
  className,
}: {
  finaalit: Finaali[];
  /** Tilaston otsikko: taulukon nimi ruudunlukijalle. */
  nimi: string;
  className?: string;
}) {
  const t = keskiIanTunnusluvut(finaalit);
  if (!t || finaalit.length < 2) return null;
  const mittakaava = poikkeamanMittakaava(finaalit, t.keskiarvo);
  const valmentajat = finaalit.some((f) => f.valmentaja);
  const kapteenit = finaalit.some((f) => f.kapteeni);
  const ensimmainen = finaalit[0].vuosi;
  const ka = desimaali(t.keskiarvo);

  return (
    <div className={className}>
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tunnusluku
          otsikko="Historian keskiarvo"
          arvo={`${ka} v`}
          selite={`${finaalit.length} finaalia ${ensimmainen}–${t.uusin.vuosi}`}
        />
        <Tunnusluku
          otsikko="Nuorin mestari"
          arvo={`${desimaali(t.nuorin.keskiIka)} v`}
          selite={`${t.nuorin.mestari} ${t.nuorin.vuosi}`}
        />
        <Tunnusluku
          otsikko="Vanhin mestari"
          arvo={`${desimaali(t.vanhin.keskiIka)} v`}
          selite={`${t.vanhin.mestari} ${t.vanhin.vuosi}`}
        />
        <Tunnusluku
          otsikko="Uusin mestari"
          arvo={`${desimaali(t.uusin.keskiIka)} v`}
          selite={`${t.uusin.mestari} ${t.uusin.vuosi}`}
        >
          <span className="mt-1 block text-sm text-muted">
            {erotusSanoin(t.uusin.keskiIka - t.keskiarvo).replace(/^./, (c) => c.toUpperCase())}
          </span>
        </Tunnusluku>
      </dl>

      <figure className="mt-8">
        <figcaption className="text-sm leading-relaxed text-muted">
          <span className="block max-w-3xl">
            Loppuottelun avauskokoonpanon keski-ikä finaalipäivänä. Palkki kertoo eron historian keskiarvoon{" "}
            {ka} vuotta, jota pystyviiva kuvaa.
          </span>
          <span className="mt-3 flex flex-wrap gap-x-6 gap-y-2" aria-hidden="true">
            <Selite vari="bg-navy">Keskiarvoa vanhempi</Selite>
            <Selite vari="bg-brass">Keskiarvoa nuorempi</Selite>
          </span>
          <span className="sr-only">{keskiIanYhteenveto(finaalit, nimi)}</span>
        </figcaption>

        <div className="taulukko relative mt-4 rounded-2xl">
          <div
            tabIndex={0}
            role="region"
            aria-label={nimi}
            className="taulukko-vieritin relative overflow-x-auto overflow-y-hidden rounded-2xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">{nimi}</caption>
              <thead>
                <tr className="bg-surface-strong">
                  <th scope="col" className={cn(otsikkosolu, kiinnitetty, "text-left")}>
                    Vuosi
                  </th>
                  <th scope="col" className={cn(otsikkosolu, "text-left")}>
                    <span className="sm:hidden">Mestari</span>
                    <span className="hidden sm:inline">Maailmanmestari</span>
                  </th>
                  <th scope="col" className={cn(otsikkosolu, "text-right")}>
                    Keski-ikä
                  </th>
                  <th scope="col" className={cn(otsikkosolu, "w-full text-left")}>
                    <span className="sm:hidden">Ero</span>
                    <span className="hidden sm:inline">Ero keskiarvoon</span>
                  </th>
                  {valmentajat && (
                    <th scope="col" className={cn(otsikkosolu, "text-left")}>
                      Päävalmentaja
                    </th>
                  )}
                  {kapteenit && (
                    <th scope="col" className={cn(otsikkosolu, "text-left")}>
                      Kapteeni
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {finaalit.map((f) => {
                  const ero = f.keskiIka - t.keskiarvo;
                  const merkki = f === t.nuorin ? "nuorin" : f === t.vanhin ? "vanhin" : null;
                  return (
                    <tr key={f.vuosi} className="group/rivi odd:bg-background even:bg-surface">
                      <th
                        scope="row"
                        className={cn(solu, kiinnitetty, "py-2.5 text-left font-medium tabular-nums text-foreground")}
                      >
                        {f.vuosi}
                      </th>
                      <td className={cn(solu, "whitespace-nowrap py-2.5 text-foreground")}>
                        {f.mestari}
                        {merkki && <Merkki tyyppi={merkki} />}
                      </td>
                      <td className={cn(solu, "py-2.5 text-right font-semibold tabular-nums text-heading")}>
                        {desimaali(f.keskiIka)}
                      </td>
                      <td className={cn(solu, "py-0")}>
                        <span className="flex items-center gap-3">
                          <Palkki ero={ero} mittakaava={mittakaava} />
                          <span aria-hidden="true" className="hidden w-9 text-right text-xs tabular-nums text-muted sm:inline">
                            {erotus(ero)}
                          </span>
                          <span className="sr-only">{erotusSanoin(ero)}</span>
                        </span>
                      </td>
                      {valmentajat && (
                        <td className={cn(solu, "whitespace-nowrap py-2.5 text-muted")}>
                          <HenkiloSolu henkilo={f.valmentaja} />
                        </td>
                      )}
                      {kapteenit && (
                        <td className={cn(solu, "whitespace-nowrap py-2.5 text-muted")}>
                          <HenkiloSolu henkilo={f.kapteeni} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-surface-strong font-medium text-foreground">
                  <th scope="row" colSpan={2} className="border-t border-border-strong px-2 py-3 text-left sm:px-3">
                    Keskiarvo
                  </th>
                  <td className="border-t border-border-strong px-2 py-3 text-right font-semibold tabular-nums text-heading sm:px-3">
                    {ka}
                  </td>
                  <td className="border-t border-border-strong px-2 py-0 sm:px-3">
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className="relative block h-11 min-w-24 flex-1 sm:min-w-24">
                        <Keskiviiva viimeinen />
                      </span>
                      <span className="hidden w-9 sm:inline" />
                    </span>
                  </td>
                  {valmentajat && (
                    <td className="whitespace-nowrap border-t border-border-strong px-2 py-3 tabular-nums sm:px-3">
                      {t.valmentajienKeskiarvo !== null ? `${desimaali(t.valmentajienKeskiarvo)} v` : "–"}
                    </td>
                  )}
                  {kapteenit && (
                    <td className="whitespace-nowrap border-t border-border-strong px-2 py-3 tabular-nums sm:px-3">
                      {t.kapteenienKeskiarvo !== null ? `${desimaali(t.kapteenienKeskiarvo)} v` : "–"}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
          <div aria-hidden className="taulukko-vihje pointer-events-none absolute inset-y-px right-px w-8 rounded-r-2xl" />
        </div>
      </figure>
    </div>
  );
}
