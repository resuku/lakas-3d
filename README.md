# Lakás 3D – berendezés- és színtervező

Helyben futó webes 3D nézet a lakásfelújításhoz. Az üres helyiségeket a felmérésből
(V15 tervezési napló) építi fel, és ezekben lehet falszínt, padlót, ajtót, szegélyt,
függönyt, gardróbfrontot és textilt próbálni, többféle fényjelenetben.

A projekt forrásadatai a `../Felujítás` mappában vannak; ez a program csak olvassa őket.

## Futtatás

```bash
docker compose up -d
docker compose exec dev npm install          # első alkalommal
docker compose exec -d dev npm run dev -- --host 0.0.0.0
```

Böngészőben: <http://localhost:5173>

Ha a változások nem jelennek meg, indítsd újra a konténert:
`docker compose down && docker compose up -d`, majd a fenti `npm run dev`.

Git Bash alatt a konténeren belüli abszolút útvonalakhoz (`/data`) `MSYS_NO_PATHCONV=1` kell.

## Adatellenőrzés

```bash
docker compose exec dev npm run check-data
```

Ez a legfrissebb live tervezési naplót keresi meg (`Felujítás/Doc`, az `old` mappa nélkül). A berendezési javaslat
termékhivatkozásait is ellenőrzi a bútorkatalógusban.
Minden helyiségadatnál ellenőrzi, hogy a hivatkozott sorban szerepel-e a modellben használt
szám, és státuszonként összesíti az adatokat. Ha a napló új verziója jelenik meg (V16…),
erre külön figyelmeztet.

## Szkennelés beolvasása (OpenPlan3D / RoomPlan)

Az OpenPlan3D „Editable plan JSON” exportja (a teljes adatcsomagban `room.json` néven)
az Apple RoomPlan nyers geometriáját tartalmazza.

```bash
docker compose exec dev sh -c 'node scripts/import-scan.mjs "/data/Képek/Scan/openplan-….json" nappali-kozlekedo'
```

A kimenet a `src/data/scans/<név>.json`: falszakaszok, nyílások és tárgyak mm-ben, a falakhoz
igazított síkrajzon. Ha létezik `src/data/scans/<név>.controls.json`, a szkript tételesen
összeveti a szkennelést a lézeres mérésekkel.

Az első szkennelés (nappali, előszoba, közlekedő; 2026-11-01) tapasztalatai:

- A fal menti pozíciók pontosak: a nyílások kezdete 2–25 mm-re egyezik a lézerrel,
  a belmagasság 2 mm-re.
- A mindkét oldalról szkennelt falak síkja a fal belsejébe esik. A szabad méreteket ezért
  a lézeres mérés adja, a falvastagság a kettő különbségéből levezethető.
- A nyílásszélességek ±65 mm-rel szórnak, ezekre a lézeres érték az irányadó.
- Az erkélyablakot a RoomPlan nem ismerte fel, a radiátort és a klímát nem is keresi.

## Termékkatalógus (festék, padló, ajtó, függöny)

A `src/data/products/` mappában valós, Magyarországon kapható termékek vannak; ellenőrzés: 2026-11-01.

**Gépi bővítés (2026-11-25/26):** a `scripts/catalog/` gyűjtőszkriptjei (leírás és szabályok: `scripts/catalog/README.md`)
a boltok nyilvános termékoldalairól gyűjtöttek; a `merge.py` ellenőrzi és olvasztja be a kimenetet (a meglévő, kézzel
felvett rekord URL / dekor szerint marad). A katalógus így 668 tételről kb. 17 400-ra nőtt:

| Fájl | Előtte | Utána | Új források |
|---|---|---|---|
| `paints.json` | 63 | 4230 | Dulux paletta (384, kevert kódok), PPG Trilak (2153), Caparol 3D-System Plus és CaparolColor (1549, német nevek), Poli-Farbe Platinum (94, színmintaképből) |
| `floors.json` | 52 | 4059 | parkettabirodalom.hu, Parkettawebáruház, Parkettadiszkont, DIEGO, OBI, Praktiker padlók; Mozaik Kerámia, MetrocsempeShop, Csempebolt járólapok |
| `doors.json` | 46 | 898 | JOLA (dekor + kialakítás szerint összevonva), Ajtógyár (Pascal Optima, Full Doors, Pol-Skone), Dooroutlet, OBI, Praktiker |
| `lamps.json` | 49 | 4463 | Bonami, OBI, Praktiker, IKEA, Watt Webshop |
| `curtains.json` | 28 | 750 | Bonami, IKEA, JYSK, DIEGO |
| `panels.json` | 1 | 161 | Lamellakirály, QWALLZ |
| `furniture.json` | 427 | 2844 | IKEA, Bútor1 (botellenőrzésig), JYSK; új típusok: dohányzóasztal, tálaló, polc, fotel, cipősszekrény (egyelőre termékhely nélkül) |

Kihagyva: a PORTA, a Zondo és a Westwing (a robots.txt tiltja a Claude-ot), a BAUHAUS és a Biano (botvédelem). A szín a
termékfotó vagy a dekorkép átlaga (`photo-sample`), festéknél a gyártói érték; hangulatfotónál és fémfényes lámpánál
közelítés. Az árak a gyűjtés napjára igazak, vásárlás előtt élőben ellenőrizendők. A választók (Felületek, Világítás,
Berendezés) keresővel és boltszűrővel kezelhetők; csoportonként 60 minta látszik, a többi a „+N” gombbal nyílik. A kirakott
oldal kódja a katalógussal kb. 11 MB (tömörítve 1,5 MB).

- `paints.json`: 63 falfestékszín (Dulux, Poli-Farbe Platinum, PPG Trilak Héra), színcsaládok szerint.
- `floors.json`: 52 padló (DIEGO, Parkettadiszkont, Praktiker, OBI, Parkettawebáruház, JOLA – szalagparketta is –, BAUHAUS), halszálkák is; köztük 9 porcelán gres járólap (2026-11-17: Csempebolt, MetrocsempeShop, Mozaik Kerámia, Forma Vivendi) a járólapos zónához. A téglalap alakú lapot a modell feles kötésben rajzolja.
- `doors.json`: 46 beltéri ajtó (Ajtógyár Pascal Optima dekorok, OBI, Praktiker, Porta, AjtóMester, PORTA gyártói dekorok, JOLA, BAUHAUS), sima, marással díszített és üvegbetétes.
- `curtains.json`: 28 függöny (IKEA, JYSK, Bonami és kisebb hazai webshopok): sötétítő, fényszűrő és áttetsző.
- `panels.json`: fa falpanel kiemelt falra (a lakberendezői tervben szereplő Okapi dió).
- `furniture.json`: 427 tétel (IKEA, JYSK, Bútor1, Bonami, Beliani, DIEGO, RS Bútor, Artpresident, Zondo, Mindigbútor, BútorCity, Westwing,
  Kanapébolt, Kanapékirály, XXXLutz, mömax, Möbelix, kisebb webshopok és a Biano piactér eladói; ellenőrzés: 2026-11-02 és 2026-11-03):
  ágyazható kanapé, L alakú (chaise-es és sarok-) kanapé, puff, TV-szekrény, TV-fal (elemlistával), étkezőasztal, szék, térelválasztó,
  szőnyeg (nappali és háló), ágy (180 és 200 × 200), éjjeliszekrény, sarok íróasztal és akusztikus falpanel. Méret és ár a
  termékoldalról (ami ott nincs, hiányzik); a szín fehér hátterű termékfotóból, ha az a színnévhez közeli, egyébként a színnévből becsült.
  Az XXXLutz, a Möbelix és a mömax élő oldala botellenőrzés mögött van, ezért ezek termékei (és a BAUHAUS ajtói, padlói) a
  Wayback Machine mentéseiből származnak: az ár és az elérhetőség a mentés napjára igaz, a `checkedAt` a mentés dátuma, az `archiveUrl` a mentés.

  Dobozbútor-forma (`form`, TV-falnál elemenként a `parts[].form`; típus: `CabinetForm`, `src/model/types.ts`).
  A forma a termékfotó alapján készül; méret nincs benne, a méret a termék `size` mezőjéből jön. Tartalma:
  - talp: lábak (szögletes, kerek, kúpos-ferde), keretes alváz, lábazat (beljebb húzva vagy egy síkban), falra szerelt, illetve talp nélkül;
  - frontok oszloponként: ajtó, fiók, billenőajtó, nyitott rekesz, üvegajtó vagy lamellás betét, relatív magassággal; vagy tolóajtók;
  - fogantyú: gomb, rúd, fogóbemetszés, fogóvájat, illetve nincs;
  - kéttónusú bútornál külön test- és frontszín (a fő szín továbbra is a `hex`), alsó polc, magasfényű front.

  Rajzolás: `src/scene/CabinetModel.tsx`. Forma nélküli terméknél és helyőrzőnél a bútortípus alapformája
  (`src/lib/cabinetForm.ts`): lábakon álló test ajtókkal. 2026-11-04-én a javaslatok, az aljavaslatok és a
  konszignáció-tervezet által választott 17 dobozbútor kapott formát (6 TV-szekrény, 4 éjjeliszekrény, 7 TV-fal); a
  színjavítás utáni új nyertesekkel 21 (Zondo Dilune, BRW Nepo, IKEA GILLERSBERG – egyszerűsítve –, Kos V8).
  A `woodOn` mezővel adható meg kéttónusú bútornál, melyik felületre kerüljön a fotótextúra.
  A termékfotók a tárolóba nem kerülnek. Ahol a fotó nem egyértelmű, a `note` mező jelzi:
  - a falra szerelt elem alsó éle feltételezés;
  - a Geluza és a Genta TV-falnak nincs elemlistája, ezért csak az alsó eleme látszik.

  A `check-data` a formákat is ellenőrzi.
- `lamps.json`: 49 lámpa (IKEA, Bonami, Praktiker, OBI, JYSK, Watt Webshop): függeszték, mennyezeti lámpa, sín / spotsor, álló-, fali és asztali lámpa, köztük a konszignáció Manie állólámpája. Izzó nélküli lámpánál a modell meleg LED izzóval számol (E27 806 lm, E14 470 lm, GU10 345 lm, G9 kb. 280 lm).

A modellszín eredete minden terméknél jelölve van:

| Jelölés | Jelentés |
|---|---|
| gyártói színkód | a gyártó saját képernyőszíne (Dulux: dulux.hu, Trilak: trilak.ppg.com) |
| gyártói színmintából | a gyártó színmintaképéből mintavételezve (Poli-Farbe) |
| termékfotóból | a termékfotó átlagszíne, háttér nélkül; fényviszonyfüggő közelítés |

A Felületek fülön a sorra kattintva nyíló szerkesztő „Katalógus” részéből lehet választani. A padlónál a lapméret, az ajtónál
a kialakítás (sima, marással, üvegbetétes) is átkerül a modellbe. A függöny kétrétegű is lehet:
áttetsző réteg a fal felőli sínen, előtte a vastag függöny. A változatban használt termékek a Kimutatások menü Termékek lapján látszanak, árral és
linkkel. Ha egy felület színét kézzel módosítod, a termék-hozzárendelés törlődik.

A J-kezdetű változatok (16 db, J1–J16) javaslatok ezekből a termékekből („kész”, berendezetlen állapot: fal,
mennyezet, padló, ajtó, függöny); nem jóváhagyott döntések. A számozás és a sorrend a `scripts/gen/numbering.py`-ban van: elöl a kiemelt
javaslatok (J1–J3, aljavaslatokkal), utánuk a többi. Az azonosító a 2026-11-03 előtti számot őrzi (pl. `j5-melyzold` = J1, `lj5` a világítása),
hogy a mentett beállítások és a vélemények megmaradjanak; a leírás végén „Korábbi száma: J5.” áll.

Stílusvonalak (2026-11-26, store v20): a választó nem szám, hanem vonal szerint csoportosít (`VARIANT_GROUPS` a `variants.ts`
végén; a vonalat a `gen_variants.py` `line` mezője vagy a `LINE_OF` adja, a számozás nem változott):

| Csoport | Javaslatok |
|---|---|
| Fekete/antracit vonal (10) | J2, JF4–JF12 (új padlóval) |
| Skandináv vonal (6) | J13, JS1–JS5 |
| Melegebb világos vonal (6) | J4, J16, JM1–JM4 |
| Japandi vonal (6) | J15, JP1–JP5 |
| Egyéb javaslatok (11) | J1, J3, J5–J12, J14 |
| Meglévő padlóval (8, alul) | JF1–JF3, JR1–JR5 |

Az új javaslatok (JF7–JF12, JS1–JS5, JM1–JM4, JP1–JP5; terveik `ljf7`…, `ljs1`…, `ljm1`…, `ljp1`…) a bővített katalógusból
készültek; mindegyikhez saját világítási terv tartozik (fekete: fekete lámpatestek; skandináv: fehér, nyír, opál; melegebb
világos: sárgaréz, opál, textil; japandi: papír, sás, bambusz).

A JR-javaslatok (JR1–JR5, 2026-11-17; azonosító `jr1-greige` … `jr5-fekete`, terveik `ljr1`–`ljr5`) a meglévő világos
laminálttal számolnak (háló, nappali, dolgozó), és a meglévő ágyat és nagy asztalat is megtartják (a változat `choices`
mezője választáskor beállítja). A járólapos zóna (előszoba, közlekedő és a nappali dolgozó felőli sávja) a JR1-ben és a
JR2-ben a meglévő járólap, a JR3–JR5-ben új járólap. A választóban külön csoportban vannak; a számozás a `numbering.py`-ban.

A JF-javaslatok (JF1–JF6, 2026-11-26, „fekete részletek”; azonosító `jf1-matt-fekete` … `jf6-vilagos-sotetko`, terveik
`ljf1`–`ljf6`) a J2 (`j17-kontraszt`) vonalát viszik tovább: mindegyikben fekete vagy antracit ajtó, fekete kilincs és
fekete lámpatestek, a kísérőanyag tervenként más (opál, rattan, sárgaréz, opálüveg, minimál sín, plasztikus formák).
A JF1–JF3 a meglévő laminálttal (és a meglévő ággyal, asztallal) számol – a JF1-ben a járólap is marad, a JF2-ben antracit,
a JF3-ban travertin hatású új lap –, a JF4–JF6 új padlóval (natúr tölgy parketta, füstös tölgy vinyl, illetve világos
tölgy sötét kő előszobával). A termékek a 2026-11-26-i bővített katalógusból valók.

Meglévő burkolat és járólapos zóna:
- `products/floors-existing.json`: a meglévő laminált és járólap (`existing: true`; szín a helyszíni fotóból a fehér tokhoz
  igazítva, lapméret fotóbecslés). A padlókatalógus elején „Meglévő burkolat” csoportként; a bevásárlólistán „megmarad”.
- A változat `hallFloor` mezője (terméke `products.hallFloor`) a járólapos zóna külön burkolata: az előszobában és a
  közlekedőben a teljes padló, a nappaliban a `floorZone` (a dolgozó felőli fal és a bontandó gipszkarton síkja között, teljes
  szélességben; N-M003-ból levezetve). A Felületek → Járólapos zóna alatt kapcsolható bármely változatnál; a meglévő járólappal indul.

A korábbi statikus javaslatgaléria (`public/galeria/`, `scripts/gallery.py`) 2026-11-04-én megszűnt: minden adata
(leírás, termékek, világítás, bútorjavaslat, színvilág) a programban is látszik. A git történetben megvan.

## Adatmodell

A helyiségek leírása a `src/data/rooms/*.json` fájlokban van, kézzel karbantartva.
Minden méret a következő formában szerepel:

```json
{ "v": 1253, "s": "M", "note": "…", "src": [{ "sheet": "10 Háló", "key": "M-006", "n": 1253 }] }
```

| Státusz | Jelentés |
|---|---|
| M | közvetlenül mért |
| D | mért adatokból levezetett (a megjegyzés megmondja, miből) |
| S | szkennelt (LiDAR), még nincs használatban |
| P | fényképről azonosított |
| A | közelítő feltételezés, például fotóbecslés |
| U | ismeretlen |

Koordináták: minden helyiségnek saját x/z tengelye van. Ennek leírása a JSON `source`
mezőjében és az Adatok fülön olvasható. A falon mért pozíció mindig a kisebb koordinátájú
saroktól értendő.

Villamos pontok (`electrical` a helyiség JSON-jában, Villamosság réteg): dugalj, kapcsoló, mennyezeti vagy fali
lámpakiállás, adat- / optikai bevezetés, elosztótábla, kaputelefon. Falon lévő pontnál `wall`, `a` (a középpont a fal
mentén, mint az opening `offset`) és `y` (a középpont magassága) – mindkettő `{v, s, note, src}`; mennyezeti kiállásnál
`light` = a helyiség `ceilingLights` elemének azonosítója (a jel a lámpahelyőrző pontján van). `state`: `existing`
(meglévő), `new` (tervezett új kiállás), `disused` (régi, lezárt). A teljes alu → réz felújításnál a meglévő pontok
helyreferenciák. A nappaliban és a dolgozóban a pontok a naplóból valók, a többi helyiségben fotóbecslések (`A`).
`yTo: "bottom"`: az `y` a szerelvény alsó éléig mért (a napló „konnektor kezdete”); `ref`: a napló mért vízszintes
távolsága a legközelebbi tárgytól (`from`, pl. „a tok szélétől”; `side`: a tárgy a fal mentén a kisebb vagy a nagyobb
`a` felé), a szerelvény szélétől. A Méretek és a Villamosság réteg együtt a dugaljaknál és kapcsolóknál méretvonallal
mutatja a padlótól mért magasságot és – ha van `ref` – a vízszintes távolságot.

A berendezési javaslat (`src/data/furnishing.ts`, kézzel karbantartva) bútor-specifikációkat tartalmaz: típus, befoglaló méret,
hely és elforgatás a helyiség rendszerében (mm), státusz (`s`), valamint a méret forrása (`basis`: naplósor, lakberendezői
konszignáció vagy feltételezés). A felmérés JSON-jába nem kerül, és a `check-data` sem ellenőrzi.

A `src/data/variants.ts` (J-javaslatok) és a `src/data/lightPlans.ts` (világítási tervek) generált fájl.
A forrásuk a `scripts/gen/gen_variants.py` és a `scripts/gen/gen_lightplans.py`; a futtatás módja a
szkriptek fejlécében olvasható.

## Funkciók

- Helyiségek: háló, dolgozó, nappali, előszoba és közlekedő. Az előszoba és a közlekedő alapból a lakás padlóját kapja (új burkolat lesz); járólap kapcsolóval mutatható. A nappali a bontás utáni állapotot mutatja (tükrös szekrény és gipszkarton nélkül), a szkennelés, a lézeres napló és a 2026-11-01-i kiegészítő mérések alapján. Az előszoba és a közlekedő két téglalap, köztük teljes magasságú átjáró; a nyílások helye a szkennelésből (S), a méretek a 40-es lapról. Saját (járólap-helyőrző) padlójuk van; a változat padlója kapcsolóval ide is kiterjeszthető. Ha a változatnak van járólapos zónája (`hallFloor`), az előszoba, a közlekedő és a nappali dolgozó felőli sávja azt kapja.
- Teljes lakás nézet: mind az öt helyiség a helyén (`src/data/layout.ts`, a szkennelés közös rendszerében, a háló és a dolgozó az ajtóik alapján illesztve). A kiválasztott helyiség a szerkesztett, a kameragombjai oda visznek. A nem modellezett helyiségek (konyha, fürdő, WC, tároló) ajtaja mögött szürke helyőrző áll.
- Bejárás: szemmagasságú séta W A S D / nyilakkal, egérhúzással körbenézve (Shift: gyorsabban, Esc: kilépés). A falakon belül marad; teljes lakás nézetben az ajtókon és átjárókon át a szomszéd helyiségbe is át lehet menni.
- Kezelőfelület (2026-11-26-i átrendezés, store v17):
  - Eszköztár a 3D nézet fölött (`src/ui/Toolbar.tsx`): helyiség, teljes lakás, nézőpont, bejárás, fényjelenet, Nézet menü
    (egy vagy két nézet, termékhű nézet), Rétegek menü (bútor, dekor, ajtók nyitva; tervezői módban adatbiztonság, zónák,
    méretek, villamosság), képernyőkép.
  - Oldalsáv (`src/ui/Sidebar.tsx`; a fejléc görgetéskor is látszik): fent a javaslat (választó, aljavaslat, kedvenc, Hozzáillő…,
    Műveletek menü: átnevezés, másolat, törlés, export, import; „Leírás és vélemények”), alatta négy fül: Felületek, Világítás,
    Berendezés, Továbbiak. A fülön tömör sorok állnak (címke, színminta, aktuális érték); egy sorra kattintva a szerkesztője a
    katalógussal az oldalsávra úszik (Vissza vagy Esc). A választott fül a böngészőben megmarad.
  - Beállítások menü (fejléc): téma, tervezői mód, fotótextúrák, könnyített megjelenítés.
  - Sötét téma (store v18, néző-szintű `theme`: rendszer / világos / sötét; alapból a rendszer beállítása): a `<html data-theme>`
    attribútum, a színek változók a `styles.css` elején, a sötét készlet a végén. Az `index.html` már betöltéskor beállítja (nincs
    világos villanás). A 3D nézetre nem hat.
- Hozzáillő változat (2026-11-26; `src/lib/remix.ts`, `src/ui/RemixPanel.tsx`): a javaslat fejlécének „Hozzáillő…” gombja. A
  kiinduló változat bepipált elemei (falszín, kiemelt falak, padló, járólapos zóna, ajtók, kilincs, szegélyléc, függöny,
  világítási terv) maradnak, a többihez 4 jelölt készül valós katalógustermékekből. Minden jelölthöz egy „minta” tartozik: az a
  beépített javaslat, amelyik a megtartott elemekhez a legközelebb áll (OKLab ΔE); a szabad elemek célszíne a mintáé, a kilincs,
  a szegély módja, az ágytextil és a világítási terv is onnan jön. A termékek pontozása: távolság a célszíntől + az arányszabályok
  pontjai (lent) + véletlen szórás. Eltérés: kicsi (a minta a kiinduló változathoz is közel áll, rokon árnyalatok), közepes, nagy
  (a minta távol áll, a kiemelésnek érezhetően el kell térnie; a padló lerakási mintája és a fa falpanel helye is a mintáé).
  Kis–közepes eltérésnél a kiemelt falak helye és a fa falpanel a kiinduló változaté. A „Megnézem” egyetlen vázlatváltozatba
  tölti a jelöltet (a bútor és a világítás igazodik), a „Mentés” megtartja, az „Elvetés” törli. A tartományon kívüli arányokat a
  jelölt figyelmeztetésként mutatja; semmit nem tilt. Gépi összeállítás, nem lakberendezői javaslat.
  - Arányszabályok (felülvizsgálva 2026-12-21): ajánlások, pontlevonással és figyelmeztetéssel. *Tartomány* (a beépített
    javaslatokban előforduló min–max): fal világossága és telítettsége, padló–fal világosság, kiemelt fal világossága,
    telítettsége és eltérése a faltól, ajtó telítettsége, függöny világossága, telítettsége és eltérése a faltól, fátyol. Ezek a
    saját javaslatainkból tanulnak („hasonlít-e az eddigiekre”). A túllépést a szabály saját tűrése méri (látható különbséghez
    kötve, nem a tartomány szélességéhez); több kiemelt fal átlagolódik. *Alapelv* (rögzített küszöb): fa a fán „majdnem
    egyezik” (faajtó–fapadló, fa falpanel–fapadló: ΔE 0,015–0,065), alaptónus-ütközés (meleg és kékes-hideg: fal–padló,
    járólap–padló), három erős szín egyszerre (kiemelés, függöny, színes ajtó), járólap rögzített kerete (9 javaslatból nem lehet
    tartományt tanulni), a fal meleg iránya (stílusajánlás, csak valóban színes falra). Kimaradt az ajtó–padló világosság (a
    fekete és a fehér ajtó miatt szinte mindent lefedett) és a járólap–padló „majdnem egyezés” (eltérő anyagnál a közeli tónus
    átmenet; épp a meglévő járólapra és laminátra szólt volna). A beépített javaslatok közül a fa a fán szabály 7-nél jelez
    (J3, J7, JS4, JM2, JP1, JP5, JR3); fejlesztői konzolban: `__lakas.remixAudit(változat)`.
  - Színforrás: beépített javaslatok vagy Wada-paletták (2026-12-21). Sanzo Wada „A Dictionary of Color Combinations” 348
    kombinációja (`src/data/wada.json`, `scripts/gen/gen_wada.mjs`; adat: mattdesl/dictionary-of-colour-combinations, MIT, a
    CMYK nyomdai profillal átszámolva – a dblodorn-féle változat egyszerű képlettel túl élénk). Szerepek: a legvilágosabb szín
    adja a falat (L 0,90–0,95, tompítva; nem meleg árnyalatnál szinte semleges), a többiből a legkevésbé telített a kiemelés
    (króma ≤ 0,085), a következő a függöny, a legtelítettebb az ágytextil. A padló, az ajtó, a kilincs, a szegély, a járólap, a
    fa falpanel és a világítás a beépített mintából jön. A palettaválasztás a bepipált színes elemhez (kiemelés, függöny,
    színes ajtó) és a megtartott padlóhoz közeli színt tartalmazó kombinációt részesíti előnyben, a harsányat kevésbé. A
    jelölt kártyája és leírása a kombináció eredeti színeit is mutatja kis felületre (párna, pléd, váza, kép). A mentett változat
    megőrzi a palettát (`wada`); a Berendezés fül Dekor csoportjában a „Színek a dekorra” gomb a párnákra, plédre, vázákra,
    tálakra, cserepekre és a futószőnyegre teszi a kombináció színeit (a legvilágosabb a falé; `DecorItem.color`), az „Eredeti
    színek” visszaállít.
  - Minták (2026-12-21): a beépített javaslatok mellett a saját változatok (másolatok, mentett Hozzáillő változatok) is lehetnek
    minták – kapcsolható, alapból be; a kedvencek kis előnyt kapnak.
- Összevetés és szavazás (2026-12-21; `src/ui/Compare.tsx`, `src/lib/snapshots.ts`; eszköztár → Összevetés): szűkített lista
  (`shortlist`, a kedvencekből vagy kézzel), a változatok egymás mellett, alatta elemenként (≠: eltér), becsült anyagköltséggel,
  az arányszabályok figyelmeztetéseivel, a kedvencekkel és a szavazati aránnyal. A képeket a program a fő nézet jelenlegi
  helyiségéből és nézőpontjából készíti: sorban betölti a változatokat (a saját bútorukkal és világításukkal), majd mindent
  visszaállít; a képek csak a memóriában vannak. Páros szavazás név szerint (`votes`: a pár két azonosítója → nyertes vagy
  döntetlen, dátummal); a rangsor párosonként 1 / ½ / 0 pontból, a lejátszott párokhoz viszonyítva. A szavazatok a konfigurációs
  fájllal utaznak, a „Visszajelzések átvétele” összesíti őket (store v21).
- Kimutatások (2026-12-21; `src/ui/Reports.tsx`, `src/lib/reports.ts`, `src/lib/elecList.ts`; eszköztár → Kimutatások ▾): külön,
  teljes képernyős lapon – a fő nézetben nincs alsó panel. Nyomtathatók (csak a lap tartalma), a táblák CSV-be menthetők.
  - Termékek: a változat termékei, lámpái, bútorai és a bevásárlólista (CSV) – a korábbi alsó panelről.
  - Anyagkiírás szakmánként: festő (helyiségenként és színenként m², liter), fa falpanel, burkoló (járólap nettó és rendelési
    m², lábazat fm), padló (m², szegélyléc fm az ajtók, átjárók és a megmaradó gardrób nélkül), profilok és küszöbök
    (burkolatváltás, csatlakozás a konyha, fürdő, WC, tároló és bejárat meglévő burkolatához). Ragasztó, fuga, alapozó, glett:
    a gyártói kiadósság és a helyszíni felmérés szerint – nincs kitalált szám.
  - Ajtók nyílásonként (AJ-01 … AJ-08, BE-01): falnyílás és ajtólap mérete státusszal, nyitásirány (balos / jobbos abból az
    irányból, amerre nyílik – a mérvadó adat abból a helyiségből, amerre a lap nyílik), teendő (csere, opcionális új lap,
    nyitott tok, a tároló takarása), termék.
  - Költségkeret: a handoff 2. fejezetének keretszámai (10 M Ft plafon; villamos 2,0–2,5 M; burkolás, festés, bontás,
    szállítás 2,0–2,5 M; konszignáció és termékek kb. 5,0 M) és a változatok becsült anyagköltsége (a saját világítási tervvel
    és a hozzá illő bútorokkal; az aktívnál a tényleges beállítással) csoportonként, sávdiagrammal.
  - Mintalista: a szűkített lista (vagy az aktív változat) festékteszterei, padló-, járólap-, ajtó-, falpanel- és
    függönymintái, bolttal, linkkel és azzal, melyik változatban szerepelnek.
  - Villanyszerelői pontlista: helyiségenként felülnézeti rajz és táblázat – a napló villamos pontjai (meglévő, tervezett,
    lezárt) a megnevezett sarokponttól mért hellyel és magassággal (státusszal), és a választott világítási terv lámpáinak
    kiállásai (mennyezeti: egyezik-e a meglévő kiállással; fali; álló- és asztali lámpánál a legközelebbi dugalj).
  - Ellenőrzések, Adatok és források (tervezői módban): a korábbi alsó panel fülei, az aktuális helyiségre.
- Alaphelyzet (Továbbiak fül): minden beállítás és változat vissza a kezdetire, megerősítéssel.
- Nyitott lehetőségek (`src/data/choices.ts`): még eldöntetlen műszaki megoldások a színváltozattól
  függetlenül kapcsolva – a háló klímájának három jelölt helye (A ágyfal, B radiátor fölött, C ajtófal)
  és a tároló takarása (nyitott, függöny, falon futó tolólap). Az ellenőrzések jelzik a klíma ütközését
  a függönnyel és a fűtéscsővel; a függöny „radiátorig” szélessége a radiátor és a klíma előtt megáll.
- Bútorok színvilága (`src/lib/furnitureFit.ts`): a változat fal-, kiemelés-, padló- és ajtószíneiből
  (OKLab) heurisztikusan pontozza a jellemző kanapé-, bútortest- és fémszíneket (jól megy / elmegy /
  kerülendő, indoklással), és becsli a beszerezhetőséget. Minden színváltoztatásra újraszámol.
- A J-javaslatokhoz illesztett világítási tervek (a javaslat számával); a javaslat választásakor a hozzá illő
  világítás bekapcsol (kikapcsolható).
- Bútorjavaslat változatonként (`src/lib/furnitureSets.ts`): termékhelyenként a katalógusból a változat
  bútor-színvilágához legjobban illő termék (a kerülendő szín kiesik; az ajánlott mérettől – napló, feltételezés – eltérő termék hátrébb
  kerül, de nem esik ki; kizárni csak a mért geometria – `SLOT_LIMITS[…].fit` – zár; a változat kárpit-, bútortest-, fa- és szőnyegszínéhez való közelség,
  a konszignáció-tervezet, az ellenőrzött ár és a kör, bővíthető asztal számít). A J7 (`j6-tervezoi`) a lakberendező termékeit kapja, ahol beleférnek
  (`FURNITURE_OVERRIDES`). A javaslat választásakor a bútorok is cserélődnek (Berendezés fül, kikapcsolható); a választóban ◆ jelöli.
- Tervezői mód (Beállítások menü; kikapcsolva a családnak szóló egyszerű felület): a további rétegek, az ellenőrzések, a források, a lámpák helye, a lámpa hozzáadása és törlése, valamint a fény finomhangolása csak ebben látszik.
  Első megnyitáskor rövid súgó (újra: Súgó gomb); telefonon figyelmeztetés és könnyített megjelenítés.
- Könnyített megjelenítés (Beállítások): árnyéktérképek nélkül, 1-es pixelaránnyal, gyengébb gépekre.
- Termékhű nézet (eszköztár → Nézet, **T** billentyű; néző-szintű beállítás): a fényjelenet helyett semleges stúdiófény, hogy a szemből
  látott felület a katalógus színét mutassa, mint a termékfotó. Ilyenkor a 3D nézet sarkában jelzés látszik, a
  Világítás fül figyelmeztet, a képernyőkép neve `…_termekhu.png`. Felépítés (`StudioLights`, `src/scene/Lights.tsx`):
  - egyenletes fehér környezet (`scene.environment`, égbolt fele 1, padló fele `STUDIO.ground`);
  - a kamerából előre világító fény (a forma a néző felé forduló és az oldallapok fényerő-különbségéből látszik);
  - halvány, meredek felülfény a bútorok alatti árnyékhoz (a mennyezet ilyenkor nem vet árnyékot);
  - rögzített expozíció; a lámpák és az ablakfény ki van kapcsolva.

  A tónusleképezés a three.js Neutral (Khronos PBR Neutral) mása, de a sötét színekből 0,04 helyett 0,02-t von le
  (`STUDIO_SPEC`): ennyi fényes visszaverődést ad a stúdiófény a matt felületeken. A normál nézet marad ACES Filmic.
  Mérés a `Kanapéfal felől` és a `TV-fal felől` nézetben, ΔE2000 a szemből látott felületekre:
  - termékhű nézet: 0,2–1,5 (TONSTAD TV-szekrény 0,5, sötétzöld fal 0,8);
  - normál, nappali fényjelenet: 6–7 (a tölgy kifakul, a telítettség −11).

  Eltérés, ami marad:
  - ferdén látott vízszintes felület: álló nézetből a padló kb. −3 L*, felülnézetből kb. +4 L*;
  - fehér felület: a Neutral leképezés a csúcsfényt tömöríti, kb. −3 L*;
  - fényes felület (TV-képernyő): a környezetet tükrözi.
- Két nézet (Nézet → „Fényjelenet + termékhű”): ugyanaz a javaslat két vásznon, közös kamerával – bal oldalt a
  fényjelenet, jobb oldalt a termékhű nézet (a vászon rögzített nézete: `Viewport` `studio`, `scene/studio.ts`).
  Ilyenkor a T billentyű és a termékhű kapcsoló nem kell. A képernyőkép a két vásznat egymás mellé teszi (`…_es_termekhu.png`).
  2026-11-04-ig ezen a helyen az A/B összehasonlítás (két változat egymás mellett) volt; a tárolt állapot v12 migrációja
  törli a `compareId`-t, a `viewMode` 'compare' értékéből 'split' lesz.
- Vélemények: név, kedvenc (★) és megjegyzés változatonként; a konfigurációs fájllal visszaküldhetők, és a
  „Visszajelzések átvétele fájlból…” gombbal egyesíthetők (a saját beállítások maradnak, az ott létrehozott új változatok bekerülnek).
- Konfiguráció mentése / betöltése (oldalsáv alja): a teljes beállítás JSON-fájlban (`app`, `version`, `savedAt`, `state`);
  régebbi fájlt a tárolt állapottal azonos migráció hoz a mostani formára. A néző-szintű beállítások (név, nézetmód,
  könnyített megjelenítés, termékhű nézet, súgó) nem kerülnek a fájlba.
- Bevásárlólista (Kimutatások → Termékek, CSV, Excelhez pontosvesszővel): az aktív változat és világítási terv termékei becsült
  mennyiséggel és összeggel (`src/lib/shopping.ts`: padló +10 %, festék 2 réteg / 12 m²/l, függöny kétszeres ráncolás, izzók foglalat szerint).
- Berendezési javaslat (`src/data/furnishing.ts`, `src/lib/furnish.ts`): a nappaliban kanapé (egyenes ágyazható + puff, vagy L alakú –
  2026-11-26 óta ez az alapértelmezés, 250–270 cm-es méretkerettel, store v19 –: a chaise az erkély felé – legfeljebb kb. 180 cm-es ággal, az ellenőrzés méri az erkélyajtó vonalához – vagy az étkező felé; sarokkanapénál a rövid ágnak is van háttámlája), a falra szerelt TV alatt alacsony TV-szekrény vagy TV-fal (az elemek
  jelzésszerű elrendezésével, `src/lib/tvWall.ts`: a magas elemek a szélekre, a TV közéjük – ha kell, a fal közepétől arrébb –, alatta a pad,
  a falra szerelt elemek a TV mellé, egy magas elem fölé vagy a TV fölé, úgy, hogy a TV-t ne takarják; az eltolást és a szűk rést az ellenőrzés jelzi), szőnyeg, lamellás térelválasztó és étkező
  (kör ø120-as asztal 4 székkel vagy bővítve 196 cm-re); a hálóban szőnyeg, éjjeliszekrények és új, legalább 180 × 200-as ágy (alapból; a meglévő keret választható);
  a dolgozóban a meglévő kb. 300 × 103 cm-es asztal, sarokasztal az ajtó melletti sarokban (rövid ág ≤ 125 cm) vagy félszigetként, 3 monitorral és laptoppal.
  Kiegészítő elemek (ötletek, méretkeret feltételezés): az étkezőben tálaló vagy társasjáték-polc a dolgozó ajtaja mellett, étkezőpad a
  bővített asztal hosszú fal felőli oldalán, zsúrkocsi; a dolgozóban keskeny könyvespolc vagy olvasófotel a háló felőli fal ablak felőli
  végén; az előszobában cipősszekrény vagy ülőpad és keskeny konzolasztal a konyhafalon. Egy elem több feltételhez is köthető (`when`, `unless`).
  Paraméteres modellek befoglaló mérettel, nem termékek; a szín a változat bútor-színvilágából jön (`furniturePalette`).
  A lehetőségek a Berendezés fülön, a megjelenítés az eszköztár Rétegek menüjében kapcsolható. Termékhelyenként (pl. a 4 szék egy hely)
  katalógusbútor választható, az ajánlott méret szerint csoportosítva („az ajánlott méretben” / „eltér az ajánlott mérettől”, mindkettő
  választható; „nem fér el” csak mért geometria alapján); ekkor a termék mérete és színe látszik, a fal mellé állított
  bútor háta a falnál marad, a székek az asztalhoz, az éjjeliszekrények az ágyhoz igazodnak. A panel jelzi, hogyan illik a termék színe
  az aktív változathoz (a legközelebbi bútor-színvilág minta ítélete). A „Javasolt termékek (★)” gomb a konszignáció-tervezetet tölti be
  (`FURNITURE_PROPOSAL`: termékhelyenként javasolt termék, alternatívák és indoklás) – javaslat, nem döntés; a V15 napló Konszignáció lapján
  „Jelölt – 3D-tervezet (nem jóváhagyott)” sorokként is szerepel. A választott bútorok a Termékek lapon és a bevásárlólistában is megjelennek. Az ellenőrzések jelzik a radiátor előtti
  zónába, az erkélyajtó megközelítésébe és az ajtólap ívébe lógó bútort, mérik az ajtók előtti szabad helyet és a fontosabb közöket
  (Méretek rétegen is).
- Aljavaslatok (`src/data/subVariants.ts`, `src/lib/subs.ts`): a kiemelt J1–J3 javaslathoz öt-öt (pl. J1-A … J1-E: klasszikus étkező,
  társasjáték-est, zöld nappali, galéria, letisztult). A falak, a padló, az ajtók és a textilek a fő javaslatéi; az aljavaslat a bútorlehetőségeket
  (kanapé, TV, asztal, tálaló, polcok, dolgozó, előszoba), a termékeket (a változat saját rangsorának egy másik helye, `rankSlot`) és az előre
  elrendezett dekort adja. A dekor színe a változat bútor-színvilágából jön (`autoDecorVariant`; a kedvelt szín csak akkor, ha nem kerülendő),
  a bútor tetejére kerülő elem a választott bútor magasságára. A fejlécben a javaslat alatti legördülőből választható; váltáskor
  csak az aljavaslat dekorja cserélődik (`origin: 'sub:…'`), a saját elhelyezésű marad. Más J-javaslatra váltva az aljavaslat kikapcsol.
  A változatválasztóban (oldalsáv) a javaslatok stílusvonalak szerint csoportosítva állnak, a végén a saját változatok
  (`src/ui/VariantOptions.tsx`); kiemelt csoport 2026-11-26 óta nincs.
- Színellenőrzés (`src/lib/colorClash.ts`): a látható bútortermék, a rögzített színű meglévő bútor vagy a dekorelem színe a változat
  bútor-színvilágában kerülendő → „⚠ Elüt a javaslat színvilágától” figyelmeztetés az ellenőrzésekben, a Berendezés fül Színellenőrzés csoportjában, a
  termékválasztóban, a dekorlistában és a gyorsinfóban.
- Dekorelemek (`src/data/decor.ts`, `src/scene/DecorModels.tsx`, `src/scene/placement.ts`; alapból rejtve): 34 jelzésszerű elem – növények,
  képek és tükrök, dekortárgyak, akusztikus falpanelek (lamellás, hatszög, filc; katalógustermék rendelhető hozzájuk, a bevásárlólistában
  lapszámmal). A Berendezés → Dekor csoportban típust választva halvány, áttetsző előnézet követi az egeret, és a falra, a padlóra vagy egy
  bútor tetejére kattintva kerül a helyére (Esc: mégse). Az M billentyűt nyomva tartva az elem egérrel húzható (a megfogás helyén marad
  az egér alatt; a kamera ilyenkor nem forog); a 3D-ben rákattintva kijelölhető, majd 5 cm-es lépésekkel mozgatható, forgatható,
  átméretezhető, áthelyezhető, másolható és törölhető. A konfigurációs fájlba is bekerül.
- Termékoldal: Ctrl (Macen ⌘) + kattintás az elemen új lapon megnyitja a termék oldalát (festéknél a gyártói színoldalt; padló, ajtó,
  függöny, lámpa, bútor, akusztikus panel). A gyorsinfó jelzi, hol van ilyen link.
- Gyorsinfó: Alt nyomva tartva (vagy I-vel rögzítve) az egér alatti elem – fal, padló, mennyezet, ajtó,
  ablak, függöny, radiátor, klíma, cső, lámpa, bútor – leírása buborékban (termék, kód, szín, ár).
- Világítási terv (lakásszintű, a színváltozattól független; `src/data/lightPlans.ts`): helyiségenként lámpák
  típussal (függeszték, mennyezeti, sín spotokkal, álló, fali, asztali), katalógustermékkel, pozícióval,
  függesztési magassággal és síniránnyal. A lámpák egyszerű, jelzésszerű formák, és valós fényforrásként
  világítanak (a fényáram és a színhőmérséklet a termékből). A panel becsli a helyiség átlagos
  megvilágítását és irányértékkel veti össze. A 3D nézetben a lámpára kattintva az adott lámpa ki- és
  bekapcsol; a fényjelenet „mennyezeti” és „kiegészítő” kapcsolója főkapcsolóként működik.
  Kiinduló tervek: V0 felmért helyek (termék nélkül), V1 tervezői koncepció, V2 LED mennyezeti lámpák,
  V3 natúr anyagú függesztékek, V4 sínes.
- Változatok (paletták): lakásszintű falszín, helyiségenként egy kiemelt fal, mennyezet,
  fa falpanel a kiemelt falon, padló (hajópadló, halszálka vagy 60×60-as lap; tónus és irány),
  ajtók (szín, kialakítás, kilincs), szegély, függöny (anyag, szélesség, hossz, nyitva vagy
  behúzva, áttetsző második réteg), gardróbfront, textil.
  Másolni, átnevezni és exportálni/importálni (JSON) is lehet őket.
- Fényjelenetek: dátum, időpont és égbolt (napállás Budapestre, valós tájolással),
  mennyezeti és kiegészítő lámpák lumennel, színhőmérséklettel és fényerővel,
  expozíció-korrekció. A jelenetek egymáshoz viszonyítva összevethetők, az abszolút
  fényerő nem hiteles.
  - Tájolás: a helyiség `north.wall` mezője az északi homlokzat felőli fal, a `north.deg` ennek a kifelé mutató iránya
    fokban (2026-11-08-i fotómérés: 6°, az erkélyhomlokzat 186°). Az oldalsáv kiírja az ablak tájolását.
  - A besütő nap (az ablakon belépő közvetlen fényáram) visszavert része (`SUN_BOUNCE_RHO`, `lib/lighting.ts`) a padlóra
    vetülő napfolt helyén fölfelé világító felületi fény (`SunBounce`, `scene/Lights.tsx`; ρ·E/π fénysűrűséggel), a
    többszörös visszaverődés (`SUN_BOUNCE_DIFFUSE`) a félgömbfényben. Az erkélyfödém és a korlát takarása még nincs a
    modellben, ezért a napfolt a valóságosnál mélyebbre ér.
  - Expozíció (2026-11-26): a szórt fényszinthez igazodik (égboltfény + a napfolt visszavert része + lámpák), a napfolt
    közvetlen fénye nem számít bele; 300 lux alatt és felett is részleges az alkalmazkodás (`ADAPT_HI`), így a jelenetek
    sorrendje a valós fényerőt követi. Korábban a napos, derült nappali sötétebb lett a borultnál (L* 57 kontra 74), most
    79 kontra 74 (az átlagos képvilágosság a nappali „Erkély felől” nézetéből).
- Rétegek: adatbiztonság-színezés, funkcionális zónák (ajtónyitás, erkélyajtó megközelítése, klíma légárama, a radiátor előtti
  szabad zóna), méretcímkék, nyitott ajtók, villamosság (a meglévő dugaljak, kapcsolók és kiállások, valamint a tervezett
  új kiállások jelzése színes kerettel, a mennyezeten kereszttel jelölt körrel; a lámpák mellette változatlanul látszanak).
- Ellenőrzések: függöny és radiátor ütközése (a sarokban is), közlekedősáv szélessége, a színvilágtól elütő bútor és dekor,
  ellentmondások és hiányzó adatok a JSON-ból.
- Képernyőkép mentése (két nézetes módban a két kép egymás mellé kerül).

A színek képernyős közelítések, nem gyártói kódok. Végső döntés előtt fizikai színminta kell.

## Képernyőképek automatikusan

```bash
scripts/shot.sh '[{"shot":"start"},{"click":"Dolgozó"},{"shot":"dolgozo"}]'
```

Fej nélküli Chromium fut Playwright-konténerben, a képek a `screenshots/` mappába kerülnek.
A lépések: `click` (gombfelirat), `toggle` (jelölőnégyzet felirata), `select` (`[sorszám, felirat]` vagy `["auto", felirat]`), `wait` (ms),
`shot` (fájlnév), `eval` (kifejezés kiértékelése a böngészőben; fejlesztői szerveren a `window.__lakas.store` a tárolt állapot, a `window.__lakas.three()` az R3F-állapot – `gl`, `scene`, `camera`), `dump` (a mentett állapot
kiírása fájlba), `hold` (billentyű nyomva tartása, pl. `["w",1500]`), `drag` (egérhúzás a 3D
nézetben, pl. `[200,0]`) `clickAt` (kattintás oldalkoordinátán, pl. `[969,107]`) `ctrlClick` (Ctrl + kattintás oldalkoordinátán; a megnyitott új lap címét kiírja) `keyDown` / `keyUp` (billentyű le / fel, pl. `"m"`) `mouseDown` (egérgomb le oldalkoordinátán) `mouseUp` `mouse` (egér mozgatása, pl. `[900,400]`), `download` (`[gombfelirat, fájlnév]`), `upload` (`[fájlmező-szelektor, fájlnév]`), `fill` (`[helykitöltő szöveg, érték]`) és `dumpEval` (`[fájlnév, kifejezés]`). Ha az első lépés `{"helpShot":"név"}`, a nyitó súgóról is kép készül; a súgót a szkript utána bezárja.

### Színhűség mérése

Fejlesztői szerveren a `window.__lakas.probe({ step?, minFacing? })` (`src/lib/colorProbe.ts`) a (bal oldali) 3D nézet
képpontjait méri az anyag színéhez; két nézetes módban a jobb oldali, termékhű vásznon a `probeB`, az R3F-állapot a
`three()` / `threeB()`. Hogyan dolgozik:
- a képernyő rácsán (`step`, alapból 16 px) sugárral keresi a látható felületet;
- csak a szemből látott felületet veszi (`minFacing`, alapból 0,85), a szellemfalat és az élek közelét kihagyja;
- textúránál a textúra átlagszíne a viszonyítás.

Felületenként (gyorsinfó-cím + anyagszín) visszaadja: `ref`, `got`, CIEDE2000 `dE`, világosság-eltérés `dL`,
telítettség-eltérés `dC`, átlagos szemből-látás `facing`, mintaszám `n`. Példa:

```bash
scripts/shot.sh '[{"click":"Nappali"},{"click":"Nézet"},{"click":"Kanapéfal felől"},{"eval":"window.__lakas.store.getState().setViewer({productView:true}) || 1"},{"wait":2000},{"dumpEval":["probe.json","JSON.stringify(window.__lakas.probe())"]}]'
```

A `shot.sh` a helyi fotótextúrákat alapból kikapcsolja (lásd lent). Helyi ellenőrzéshez valamelyik lépésbe kell
egy `{"photoTextures":true}`.

## Helyi fotótextúrák (termékfotóból)

Padló, ajtó és dobozbútor valódi felülete a gyártó vagy a bolt termékfotójából. A képek szerzői jog alatt állnak, ezért
**csak helyben** vannak: a kimenet (`public/textures-local/`) és a letöltések (`textures-src/`) gitignore-oltak, a
kirakott oldalra nem kerülnek (a Pages a tárolóból fordít). Ha a mappa hiányzik, a program a sima színeket mutatja.
A Beállítások menüben kapcsolható („Fotótextúrák”, néző-szintű beállítás); a kapcsoló csak akkor látszik, ha vannak ilyen képek.

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/w" -w /w python:3.12-slim \
  sh -c "pip -q install pillow numpy && python -I scripts/textures/prep_textures.py [termékazonosító ...]"
```

A források a `scripts/textures/sources.json`-ban vannak (URL, kivágás, valós méret – kép nincs benne):

- **floor** – felülnézeti dekorkép.
  - A szkript a sötét illesztések mentén kikeresi a lapokat; ahol az illesztés világos vagy a kép sötét, `rects` adja
    meg kézzel. Ellenőrző kép: `textures-src/debug/<id>_planks.jpg`.
  - A program laponként egy véletlen valódi lapot rajzol a katalógus lapméretével (`lib/floorTexture.ts`): véletlen
    kivágás és tükrözés, lehetőleg a laphoz illő arányú forrásból.
  - Hajópadlón és halszálkán működik; a halszálkás dekorkép 45°-kal elforgatva, kézzel kijelölt lapokkal.
- **wood** – faminta valós méretben (`size`, m). A kép lehet:
  - egész;
  - `crop` szerint kivágva;
  - `quad` szerint (4 sarok, a `ref` méretű képen mérve) perspektívahelyesen kivágva.

  A `mask` sávot (pl. fogantyú) a mellette lévő erezet tükre pótolja. A `same` ugyanazt a dekort adja egy másik
  terméknek (közös fájl).
  - A minta ajtón a tokra, a takarólécre és a lapra kerül; dobozbútoron a test- és frontpanelekre, ha a forma nem ad
    külön színt.
  - Az UV valós méretű (`Box` `map` + `mapSize`). A mintánál kisebb lap egy ismétlésen belül marad, a legfeljebb 25 %-kal
    nagyobb nyújtva kerül rá, a még nagyobbon a minta tükrözve ismétlődik.

Közös mezők: `rotate` (fok; függőleges lapoknál 90, halszálkánál −45) és `flat: false` (fényátmenet-kiegyenlítés nélkül).
A letöltés neve az URL kivonatát is tartalmazza, így más forrásra váltva a szkript újra letölt.

A nagy léptékű fényátmenetet a szkript kiegyenlíti, és jelenti, mennyire tér el a textúra átlagszíne a katalógus színétől.

A szín forrása:
- Fehér hátterű termékfotó: a textúra színe megbízható.
- Szobafotó vagy render: a kép fénye nem a bútor színét mutatja. Ilyenkor csak az erezet jön a fotóból, az átlagszín a
  `matchHex` szerinti referenciára igazodik (Zondo Dilune: a katalógusé; Kos V8: a forma frontszíne).

Állapot 2026-11-04-én: 32 tétel.
- A J-javaslatok mind a 13 padlója.
- Ajtók: a 7 fautánzatú ajtó (6 dekor). Az egyszínű fehér és kasmír ajtóknak nem kell minta.
- Dobozbútorok: TONSTAD TV-szekrény és éjjeliszekrény, TAPDRUP, ALSTED, HOKKSUND, KALLAX, KEVIN, HEMNES, Zondo Dilune,
  BRW Nepo, IKEA GILLERSBERG (bambusz), Kos V8 (a tölgy frontok és a nyitott dobozok).

Ami kimaradt, és miért:
- Geluza, BREVAS, Genta: a fa felület a fotón takart, árnyékos vagy túl kicsi.
- Veneti: a tölgy rész árnyékban van.

2026-11-04: ahol a katalógus színe nagyon eltért a fotótól (főleg a színnévből becsült színeknél), a `hex` a textúra
átlaga lett (`hexSource: photo-sample`, a régi érték a `note`-ban). ΔE76:
- TAPDRUP: #d8c19a → #b39c8a (16,9);
- HEMNES: #d4d1c2 → #f0f0eb (12,2);
- ALSTED: #c9a56e → #e3be93 (11,6);
- KEVIN: #c9ad85 → #c8a379 (5,3);
- Charleston tölgy ajtó: #A18069 → #937159 (5,9). A `variants.ts` újragenerálva; a mentett állapotban a v13 migráció javítja.

A színillesztés ettől 38 helyen mást választ:
- éjjeliszekrény: a TAPDRUP helyett GILLERSBERG, BRW Nepo vagy HOKKSUND;
- TV-szekrény: J5/J11/J14-ben az ALSTED helyett Zondo Dilune;
- TV-fal: J5/J11/J14-ben a Geluza helyett KEVIN.

## Kirakás (GitHub Pages)

A `main` ágra történő feltöltés után a `.github/workflows/pages.yml` lefordítja (`npm ci`, `npm run build`)
és kirakja a programot: <https://resuku.github.io/lakas-3d/>. A Vite relatív útvonalakkal fordít (`base: './'`),
az oldal `noindex` jelzést kap. A helyi fotótextúrákat (`public/textures-local/`) a build a `dist/`-ből is törli
(`vite.config.ts`, `noLocalTextures`), így kézi kirakásnál sem kerülnek ki.

Levétel: a tároló Settings → Pages oldalán a kirakás kikapcsolása (vagy `gh api -X DELETE repos/resuku/lakas-3d/pages`).
A tároló commitjai a GitHub noreply címével készülnek (tárolószintű `git config`).

## Következő lépések

1. Beépített LED-sávok (médiafal, polcok) a bútorokkal együtt – a mennyezeti koszorút bontjuk (user, 2026-12-21); a kiválasztott festékek, padló- és ajtódekorok fizikai mintáinak fotója szürkekártyával.
2. A közlekedő hosszának közvetlen mérése; a WC- és fürdőajtó nyitásiránya; falvastagságok (lásd a helyiségek „missing” listáját).
3. A bútor-konszignáció átvezetése a naplóba jóváhagyás után; az aljavaslatok a többi J-javaslathoz, ha az irány beválik.
4. Ütközésjelzés a dekor és a bútorok között; a kiegészítő bútorokhoz (tálaló, polcok, előszoba) katalógustermékek.
