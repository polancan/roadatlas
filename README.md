# RoadAtlas – osobní cestovatelský plánovač

Česká webová aplikace pro plánování roadtripů a vedení soukromé historie cest. Veřejný repozitář obsahuje pouze zdrojový kód. Při prvním spuštění je atlas prázdný; žádné výlety, fotografie ani rezervace nejsou součástí repozitáře.

## Nejnovější verze: V22 – fotografie a videa z cest

- MP4, MOV, M4V, WebM do 512 MiB, postupný přenos po 8 MiB a přehrání přímo v galerii.
- Datum a poloha z dostupných explicitních QuickTime/MP4 metadat; přiřazení ke dni výletu, ruční opravy, mapa a stažení originálu.
- Volitelný import videí z ZIP, bezpečné oprávnění ke čtení i zápisu, rozpoznání formátu a HTTP Range.
- Bez změny DB schématu; bez externího API, bez převodu kodeků. [Návod, limity a zálohování](docs/photos.md).

### V21.2 – fotografie podle dne výletu

- Automatické pořadí dne výletu z lokálního data pořízení a termínu přiřazeného výletu.
- Seskupení a filtr podle dne, počet fotografií v itineráři s odkazem a filtrování fotografií na mapě.
- Snímky bez data či mimo termín jsou označeny samostatně; termín lze upravit bez změny originálů.
- [Pravidla, návod a testy](docs/photos.md). Bez změny DB schématu.

### V21.1 – import fotografií z iPhonu přes ZIP

- Alternativa k systémovému výběru stovek fotografií v iOS: import ZIP z aplikace Soubory do 2 GiB.
- Archiv se kontroluje a rozbaluje po jednotlivých snímcích, bez uploadu archivu na server.
- Originální data se nemění, GPS a datum se čtou jako u běžného importu.
- Videa jsou od V22 volitelná, systémové položky a nepodporované typy jsou přeskočeny. ZIP64 a šifrované archivy nejsou podporovány.
- [Návod pro iPhone, limity a testy](docs/photos.md). Bez změny DB schématu.

### V21 – chytré plánování

- Šest variant trasy, porovnání vzdálenosti, času a orientačních nákladů.
- Zajímavosti podél vypočítané silniční trasy (OpenStreetMap/Overpass).
- Denní předpověď pro plánované zastávky a srovnání dostupných termínů.
- CS/EN/DE pro nový plánovač, navigaci a základní formuláře výletů;
  specializované starší moduly zůstávají zatím česky.
- AI návrhy přes výměnu zadání/JSON nebo volitelný lokální kompatibilní
  model s autentizovaným API a explicitním souhlasem; bez automatických zápisů.
- [Použití, API, poskytovatelé a omezení](docs/advisor.md). Bez změny DB schématu.

### V20 – hromadná galerie a GPS kontrola

- Až 300 souborů v jedné dávce (20 MiB na soubor), postupné odesílání,
  bezpečné zastavení a pokračování dosud neodeslaných fotografií.
- Automatické skupiny podle EXIF data a typu, kandidáti na screenshoty,
  filtry, hledání, potvrzené hromadné mazání.
- Ruční doplnění GPS přes mapu, zastávku nebo návrh z blízké fotografie.
- Rozpoznání potvrzení rezervace z obrázku pomocí OCR v prohlížeči,
  s ruční kontrolou a uložením pobytu.
- [Použití, omezení, přechod a testy](docs/photos.md). Bez změny DB schématu.

### V19.1 Local – oprava mapy v LAN

- Opravuje chybné `Referrer-Policy: no-referrer` na hlavní mapové stránce
  v LAN proxy. Interaktivní mapy OpenStreetMap získají skutečný origin
  aplikace; soukromé cesty/parametry se do externího Referer nepřenášejí.
- Stačí zastavit V19 a nahradit `lan-proxy.mjs` opraveným souborem
  z `local/lan-proxy.mjs`. DB, účty, soubory a webový build zůstávají stejné.
- [Diagnostika mapy 403](docs/lan.md#5-mapa-openstreetmap-hlásí-403).

### V19 Local – přístup z telefonu a domácí sítě

- Výchozí režim zůstává pouze na localhostu. Nový výslovný LAN režim
  na jedné privátní IPv4 dovolí přihlášení z telefonu / počítače ve stejné podsíti.
- Stejná databáze, fotogalerie, EXIF a původní soubory, účty a role.
- Podpora HTTPS s vlastním důvěryhodným certifikátem; dočasný HTTP režim
  jen po výslovném potvrzení. Správce musí být vytvořen nejprve lokálně.
- Windows: `START_RoadAtlas_LAN.cmd`. [Návod, firewall, TLS a testy](docs/lan.md).

V19 a V19.1 měnily pouze lokální distribuci.

### V18 – vyúčtování výletu

- Jednotný přehled plánovaných a skutečných nákladů: palivo/dobíjení, ubytování,
  cestovní poplatky (mýto, známky, mosty, tunely, parkování, trajekty) a ostatní.
- Rezervace se promítají přímo do rozpočtu; starší pobyty lze propojit s ručními
  výdaji, případně je vyloučit. Potvrzená platba je vedena odděleně od rezervace.
- Rozpočítání na haléře mezi vybrané účastníky, skutečné podíly podle kategorií,
  návrhy vyrovnání, upozornění na neúplné údaje, export CSV a tisk / PDF.
- [Návod, pravidla výpočtu a regresní testy](docs/settlement.md).
- [Lokální instalace a aktualizace](local/README.md).

### V17 Local – SMTP a notifikace

- Univerzální SMTP s povinným TLS, zkušební zpráva, fronta a historie,
  volitelný předmět/úvod/podpis, opakování při dočasné chybě.
- Pozvánky k registraci s jednorázovým kódem, potvrzení registrace a e-mailová
  obnova hesla běžného účtu; správce zůstává místním rezervovaným účtem.
- Dobrovolné připomínky odjezdu, rezervovaného ubytování a konce platnosti známky.
  Respektují uživatele, členství a skutečný stav; neposílají se hostovanou Site.
- [Návod pro Gmail, SMTP2GO, Brevo, zabezpečení a testy](docs/smtp.md)
- [Lokální instalace a aktualizace](local/README.md)
- [Architektura modulů](docs/architecture.md)

SMTP z V17 zůstává lokální rozšíření; V18 vyúčtování funguje i na hostované Site.
Skutečný poštovní účet není součástí repozitáře. Aktualizaci dělejte vždy po
zastavení serveru a záloze celé složky data.

### Doporučené spuštění z veřejného zdrojového kódu

```sh
npm ci
npm run build
node scripts/package-local.mjs ../RoadAtlas_Local
cd ../RoadAtlas_Local
npm ci
npm start
```

Aplikace sama založí/migruje prázdnou SQLite databázi, ve Windows alternativně
spusťte START_RoadAtlas.cmd. Při prvním spuštění nastavte heslo účtu spravce.
Test: node verify-local.mjs; SMTP: node mail-test.mjs (OpenSSL v PATH).
SMTP je standardně vypnuté. Server je standardně dostupný jen z tohoto počítače; pro volitelný LAN režim viz [návod](docs/lan.md).

## Funkce

- Plánování výletů, zastávek a denních itinerářů, úprava pořadí a mazání zastávek.
- Mapa, vyhledávání míst, výpočet trasy po silnici a otevření navigace v Google Maps.
- Interaktivní atlas navštívených zemí, seznam nápadů a rozpočet v CZK.
- Soukromé a sdílené prostory s účty a rolemi správce, editor a čtenář; ochrana proti přepsání souběžných úprav.
- Plánované i skutečné zastávky, průjezdy a noclehy v oddělených itinerářích; délka z tachometru nebo odhad po silnici.
- Více vozidel a cestujících, odhad paliva podle posádek, výdaje rozdělené mezi vybrané účastníky a návrhy vyrovnání.
- Fotogalerie s načtením GPS a data pořízení z EXIF, manuální úprava údajů a přidání místa do itineráře.
- Evidence ubytování, termínů, cen a stavů; předvyplnění z textu potvrzení rezervace a odkaz na hledání na Booking.com.
- Export a import dat ve formátu JSON (originální fotografie se zálohují samostatně).

**V4 – cestovní nástroje:**

- GPX záznamy jako samostatná GPS stopa, včetně vzdálenosti a pojmenovaných bodů.
- Fotodeník z EXIF/GPS, seskupení blízkých fotografií a kontrola duplicit.
- Účtenky a potvrzení: TXT, EML s plain-text MIME obsahem, lokální OCR pomocí Tesseract.js (čeština, angličtina a němčina); obrázek se zpracovává v prohlížeči. Žádné odesílání dokladů. Při sestavení se z npm balíčků připraví modely v public/ocr.
- Cizí měny s uloženým ručně zadaným kurzem, tankování a spotřeba mezi plnými nádržemi. Tankování zapisuje výdaj do rozpočtu.
- Offline HTML s plánem a deníkem, nákresem bez mapového podkladu, ubytováním a rozpočtem; nové offline body se importují z JSON. Tiskový výstup lze uložit do PDF.
- Statistiky výletů, kilometrů, noclehů, zemí, paliva a skutečných výdajů.

**Omezení v historické V4:** automatické přeposílání rezervací z e-mailové schránky, přímá synchronizace Booking.com, automatické kurzy a offline silniční navigace ještě nejsou implementovány. Kontrola: `node scripts/roadatlas-test.mjs`.

## Technologie

React, TypeScript, Vinext/Vite, Cloudflare Workers, Drizzle ORM a D1 (SQLite); R2 pro soubory fotografií. Leaflet, OpenStreetMap/Nominatim, OSRM a exifr. Externí mapové a směrovací služby vyžadují internet a jejich dostupnost a limity jsou mimo kontrolu aplikace.

## Historický vývojový postup (starší Worker preview)

Požadavky: Node.js 22.13+ (doporučeno aktuální LTS), npm, Git. Aplikace běží jako lokální Worker s emulací D1 a R2.

```sh
npm ci
npm run build
```

Na čistém lokálním úložišti aplikujte všechny databázové migrace **jednou**, v tomto pořadí:

```sh
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_gigantic_daimon_hellstrom.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_outstanding_black_tom.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_harsh_zombie.sql
npm run dev
```

Otevřete URL z terminálu (pouze loopback `127.0.0.1`). Vývojový režim používá testovou identitu, pokud není k dispozici ověřená identita platformy. Nepoužívejte jej na veřejném serveru. Produkční build naopak vyžaduje ověřenou identitu. Ukládaná lokální data jsou v ignorované složce `.wrangler/state`. Kontrola typů: `npx tsc --noEmit`.

## Nasazení a bezpečnost

RoadAtlas používá oddělené soukromé prostory a skupinové prostory s rolemi. V původním nasazení zajišťuje autentizaci platforma Sites, kde je nutné povolit přístup každému pozvanému členu; skupinové členství se potom kontroluje samostatně v aplikaci. Uživatelé mohou do nového prostoru explicitně zkopírovat výlet a připojené ubytování (nikoliv fotografie). Kopie se dále nesynchronizuje s originálem.

Pro existující databázi z první verze nakonfigurujte tajnou produkční proměnnou `ROADATLAS_OWNER_EMAIL` na ověřený e-mail původního vlastníka; díky tomu zůstane jeho historický atlas ve scope personal. Nová data ostatních uživatelů se oddělují stabilním ID. Používejte všechny tři migrace, nevymazávejte existující D1 ani R2.

**Nevystavujte Worker přímo veřejnému internetu.** Produkční kód důvěřuje identitním hlavičkám přidaným ověřenou platformou Sites. Vlastní hostování vyžaduje ověřenou autentizační bránu, která odstraní identitní hlavičky dodané klientem, nastaví ověřená ID a e-maily a znemožní přímý přístup k Workeru; dále vlastní D1, R2 a aplikované migrace. Samostatná produkční integrace s jiným poskytovatelem přihlášení nebyla ověřena. Veřejný GitHub repozitář neznamená veřejně dostupná osobní data. Manifest neobsahuje ID soukromé instance.

Nikdy necommitujte databáze, fotografie, obsah e-mailů, zálohy ani přístupové údaje. Při importu potvrzení ukládejte jen nezbytné údaje, nikoliv rezervační PINy, osobní či platební informace.

## Orientace ve zdrojích

- `app/page.tsx`, `app/model.ts` – hlavní plánovač a datový model
- `app/map.tsx` – mapa a itinerář
- `app/photos.tsx`, `app/photo-tools.ts`, `app/api/photos/` – fotografie a EXIF
- `app/stays.tsx`, `app/stay-model.ts` – ubytování a import potvrzení
- `app/api/state/route.ts`, `db/`, `drizzle/` – stav a databáze
- `app/workspace-*.ts*`, `app/api/workspaces/` – účty, skupiny, oprávnění
- `app/team-budget.tsx`, `app/split-model.ts` – posádky a výpočet nákladů
- `public/data/`, `public/vendor/`, `vendor/` – mapové podklady a licence knihoven
- `worker/`, `vite.config.ts`, `scripts/` – build a lokální Worker

## Licence a externí obsah

Samostatná licence pro vlastní projekt zatím nebyla stanovena. Licence přibalených knihoven a dat jsou ponechány u příslušných souborů (zejména `public/vendor/`, `public/data/`, `vendor/` a `scripts/vite/`). Mapové podklady © OpenStreetMap contributors; zachovejte povinné atribuce. Booking.com a Google Maps jsou externí služby, nikoli součást tohoto projektu.

## V6 – mobilní režim a tankování

- Režim **Na cestě** a mobilní spodní navigace; instalace na plochu iOS přes Safari (webová aplikace, ne nativní App Store aplikace).
- Odjezd pouze s plnou nádrží a tachometrem; jednotlivá tankování; návrat s plnou nádrží. Spotřeba = 100 × litry od odjezdu po poslední plnou nádrž / rozdíl tachometru. Výpočet odděleně podle vozidla; platby rovnou do rozpočtu.
- Fotoaparát a místní OCR účtenky (množství, částka, měna, datum; tachometr obvykle ručně). Předvyplněné údaje vyžadují kontrolu. Volitelné přiložení snímku do zabezpečeného R2 prostoru jako JPEG bez původních EXIF dat, přístup jen pro členy prostoru. Doklady nejsou ve veřejném repozitáři.
- GPS bod při výslovném použití polohy; rychlý záznam noclehu, výdaje a fotografie. Při výpadku zůstávají neuložené údaje v otevřené stránce; po znovupřipojení aplikace opakuje uložení. Plně offline synchronizace není součástí V6.

## V7 – offline deník, GPS a garáž

- V režimu **Na cestě** lze před odjezdem povolit offline kopii na zařízení. Deník ukládá itinerář, účetní a skutečné záznamy, tankování a přílohy místně; při připojení sloučí nekolizní změny do stejného přihlášeného prostoru. Při kolizi se data nepřepíší, lze stáhnout zálohu JSON a čekající přílohy. Offline mapové podklady a navigace nejsou zahrnuty.
- OCR tachometru vyhledává celkový stav km, nikoli denní počítadlo; výsledek je třeba zkontrolovat. OCR modely se při přípravě deníku uloží na zařízení.
- Garáž propojuje vozidla napříč výlety, historii tankování a váženou spotřebu podle skutečně měřených kilometrů.
- `ios/` obsahuje samostatný SwiftUI/CoreLocation GPS záznamník pro pozadí s ručním spuštěním a exportem GPX bez připojení. GPX lze importovat online i offline. Projekt je připravený ke sestavení a podepsání v Xcode; není distribuovanou aplikací a nebyl zatím ověřen na fyzickém iPhonu.

## V8 – Android a posádky naživo

- V režimu Na cestě lze dobrovolně sdílet aktuální GPS a dočasnou trasu s oprávněnými účty stejného prostoru u vybraného výletu. Samostatný prostor pro každý výlet/skupinu omezuje publikum. Každá relace má vlastní značku posádky, vozidlo, čas poslední polohy a expiraci (1–24 h). Ukončení maže relaci; vypršené relace nejsou vráceny API a při dalších požadavcích se fyzicky promazávají. Pokud server nelze při ukončení kontaktovat, poslední známá poloha zůstává dostupná do potvrzení nebo expirace.
- Webová živá poloha vyžaduje otevřenou aktivní stránku, GPS a připojení. Když je signál nedostupný, mapa výslovně označí poslední známou polohu. Celá přesnější GPX stopa se do itineráře importuje samostatně.
- Native iOS (`ios/`) a Android (`android/`) samostatně ukládají GPS při navigaci; zdrojové projekty nejsou distribuované aplikace. Nativní živá synchronizace není hotová: soukromý Sites dispatch vyžaduje přihlášení nebo servisní přístup; servisní token nesmí být předán mobilním klientům. Nutná bezpečná autentizace/párování a dostupný endpoint. Oprávnění webu se nemění.


## V9 – Nastavení trasy a trajekty

- Volby pro celý výlet a každou etapu: dálnice, zpoplatněné úseky a trajekty; vlastní trajekt mezi dvěma terminály s dobou plavby, odbavením, cenou a odkazem.
- OSRM/Valhalla podle požadavků; striktní omezení kontrolují označení v mapových datech a mohou výpočet odmítnout. Mapová data nenahrazují kontrolu dálničních známek ani jízdních řádů.
- Přehled etap (vzdálenost, čas, mapová klasifikace), označení trajektů na mapě, oddělení silničních km pro palivo, přenos ceny do rozpočtu a tisk/offline export.
- Test: `node scripts/route-planning-test.mjs` (simulované odpovědi služeb; bez živých jízdních řádů).



## V10 – Dálniční známky, kurzy a synchronizace

- V garáži evidence země, skutečné platnosti od/do, ceny a měny známky. Z výletu vyberte známku přiřazeného vozidla; krátkodobá celá kupní cena jednou, roční cena / počet kalendářních dnů platnosti × využité dny v termínu výletu. Všechny podíly mezi všechny cestující. Potvrzený skutečný podíl se uchovává odděleně od plánu; opakovanou krátkodobou známku lze evidovat bez dalšího nákladu. Doklad/datum konce ověřte, rychlá data jsou návrh.
- Historický kurz ČNB v online výdajích, tankování a známkách; ruční kurz banky a fallback pro nepodporované měny/offline. Přepočet z množstevní jednotky na jednu jednotku měny.
- Offline merge porovnává chybějící a undefined volitelné JSON vlastnosti ekvivalentně, skutečné konflikty zůstávají blokující. Nová verze offline statického balíčku.
- Bezpečný návrh nativního párování: `docs/native-pairing.md`; nezpřístupňuje API GPS bez přihlášení.
- Test: `node scripts/vignette-test.mjs` včetně poměrného rozúčtování, přestupných roků, zahraniční měny, fixace vyrovnání, parseru kurzovního lístku. Další testy `node scripts/roadatlas-test.mjs` a `node scripts/route-planning-test.mjs`.

### V14 – modulární příprava a soukromé dokumenty

Příprava a pravidla: technické profily garáže (více pohonů, Euro, rozměry,
hmotnost), země a preference nocování, parametry soupravy a ručně zapsaná
upozornění s platností a zdrojem. Vyhodnocení neověřuje legislativu
ani neurčuje povolený vjezd. Dokumenty: soukromé přílohy spravované vlastníkem
prostoru, koš, stažení a trvalé odstranění. Oddělený JSON plánovacích záznamů
se importuje po obnově hlavní zálohy bez přepsání existujících profilů.
Podrobnosti a plán dalších migrací: [docs/architecture.md](docs/architecture.md).

### V15 – zóny, kempy, alternativy tras a dojezd

V Přípravě a pravidlech jsou čtyři nové záložky: **Emisní zóny** (vlastní
GeoJSON a průnik s uloženou trasou; mapoví kandidáti OSM), **Kempy a noclehy**
(vyhledání, vybavení, vlastní místa a vložení do itineráře), **Porovnání tras**
(stávající směrovací engine, náklady, dálniční známky, původní trajekty),
**Tankování a dojezd** (kompatibilní stanice, ruční ceny, rezerva a spotřeba).
Žádná autoritativní legislativní databáze ani živé ceny; výpočet je orientační.
Starší V14 JSON import je podporován, nové plánovací exporty jsou v2.
Testy: `node scripts/expedition-test.mjs`, `node scripts/planning-test.mjs`
a předchozí regresní testy. [Architektura](docs/architecture.md).

### V16 – účty a kontaktní karty

- Hosted: ChatGPT signs in users; RoadAtlas registration is a private profile associated with the stable authenticated user ID. Site audience remains unchanged. Group invitations still require Site access.
- Local: first start creates the reserved administrator `spravce` (minimum 12-character password) and retains the V15 owner ID/data scope. One-time invitations create separate accounts; administrators may disable accounts, revoke sessions or set a replacement password. Users change their own passwords. Loopback-only; do not expose the runner to the Internet. Local credentials and sessions are never used by the hosted Worker.
- Each trip has a shared roster (the same participant IDs as cost allocation). Optional contact cards and account links are included in trip JSON; people without a login remain supported. Copying a trip into another workspace omits contact cards and account links. Consent-based directory exposes only name, phone and contact email to existing workspace members; home address/emergency contact stay private until deliberately added to a trip.
- Offline copies are unencrypted browser storage. Use a separate browser profile per account and a locked device; logout removes a clean offline copy and refuses to discard pending unsynced data. Full local snapshots include account hashes and contacts and must be kept private. Reverting to a pre-V16 executable requires restoring the matching pre-upgrade snapshot.
