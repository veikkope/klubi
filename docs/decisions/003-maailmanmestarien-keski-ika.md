# 003: Maailmanmestarien keski-ikä taulukoksi kuvan tilalle

**Tila:** Hyväksytty · **Päivä:** 2026-12-02 · **Päättäjä:** kehittäjä (asiakkaan toive: modernisoi kuva brändin mukaiseksi, helposti ylläpidettäväksi taulukoksi)

## Konteksti
Vanhan sivuston `mmtilasto.htm`-sivulla oli Excelistä tehty pylväskaavio maailmanmestarien keski-iästä (`MMvoittajienIKA.png`, 1930–2022). Migraatio vei sen MM-mitalitaulukon Lisätiedot-kenttään kuvana, väliotsikkona ja käsin kirjoitettuna selitteenä ("historian keskiarvo, 27,5 vuotta"). Kuvasta ei voi lukea dataa (WCAG, GEO), se ei sovi sivuston ilmeeseen eikä sitä voi päivittää ilman Exceliä. Sihteerin lähdetaulukko `data/WCfinalwinners2026.ods` sisältää jokaisen finaalin avauskokoonpanon syntymäaikoineen sekä valmentajan ja kapteenin (välilehti Kuva: keski-iät 1930–2026).

## Päätös
Data on tavallinen Jalkapallotilasto `jalkapalloTilasto-mm-mestarien-keski-ika` (kategoria Arvokisatilasto, osoite `mm-mestarien-keski-ika`, joten se näkyy Arvokisat-sivun MM-kisat-osiossa mitalitaulukon jälkeen). Yksi rivi finaalia kohden: Vuosi, Mestari, Keski-ikä ja valinnaisesti Valmentaja, Valmentajan ikä, Kapteeni, Kapteenin ikä. Kentän `kaavio` uusi arvo `keski-ika` (näkyy FIFA-ranking- ja arvokisatilastoissa) kytkee päälle laskennan `lib/keski-ika.ts` ja komponentin `components/kaaviot/keski-ika.tsx`: tunnusluvut (historian keskiarvo, nuorin, vanhin, uusin) ja HTML-taulukko, jonka jokaisella rivillä on palkki poikkeamana historian keskiarvosta, sekä valmentajien ja kapteenien keskiarvot alarivillä. Studio tarkistaa rivit tiukasti vain, kun kuvaaja on valittu. Vanha kuva, väliotsikko ja selite poistetaan mitalitaulukosta (`scripts/kerta/2026-12-02-mm-keski-ika.ts`).

## Seuraukset
- Sihteeri lisää MM-finaalin jälkeen yhden rivin (ohjekortti `docs/ohje/arkisto/maailmanmestarien-keski-ika.md`). Keskiarvoa ja kuvaa ei enää päivitetä käsin.
- Palkki poikkeamana keskiarvosta korvaa alkuperäisen kaavion katkaistun y-akselin: ero näkyy selvästi rehellisellä nollakohdalla (keskiarvo), ja vaakapalkit toimivat myös puhelimessa, missä 23 pystypylvästä eivät mahdu.
- Ei kaaviokirjastoa eikä JavaScriptiä: palvelin renderöi taulukon, palkit ovat koristetta (`aria-hidden`), ero on myös tekstinä ruudunlukijalle.
- Lähdedata `data/mm-mestarien-keski-ika.tsv` on muodostettu ODS:stä samalla kaavalla kuin sihteerin taulukko (päivät / 365, 11 pelaajan keskiarvo); 22 ensimmäistä finaalia täsmäävät välilehden Kuva lukuihin. Vuoden 2026 valmentajariville oli kopioitunut Argentiinan Lionel Scaloni; korjattu Espanjan päävalmentajaksi Luis de la Fuente (s. 21.6.1961, 65,1 v). Valmentaja vahvistettu 2.12.2026. Kapteeniksi oli lähteessä merkitty Lamine Yamal (19,0 v); asiakas korjasi 2.12.2026: kapteeni oli Rodri (s. 22.6.1996, 30,1 v), `scripts/kerta/2026-12-02-mm-kapteeni-2026.ts`.
- Arvokisakyselyt (`sanity/lib/queries/arkisto-laajennus.ts`) hakevat nyt `kaavio`-kentän; testi valvoo, että jokainen taulukkoprojektio hakee sen.
- Huuhkajien vastaavat ikäkaaviot (`suomenika.htm`) ovat yhä kuvia; sama malli sopisi niihin, jos data löytyy.

## Hylätyt vaihtoehdot
- Uusi kuva samasta datasta brändin väreillä: näyttäisi paremmalta, mutta ei saavutettava eikä päivitettävissä ilman kehittäjää.
- Pystypylväskaavio (kuten alkuperäinen) SVG:nä: 23 pylvästä ei mahdu puhelimeen luettavasti, ja katkaistu akseli liioittelee eroja.
- Jokaisen finaalin avauskokoonpano pelaajittain sivulle: kiinnostavaa, mutta 11 riviä lisää ylläpitoa joka finaalissa; lähde-ODS säilyy, jos tarve tulee.
