# V21 – Smart trip planning / Chytré plánování

Nová položka v navigaci a odkaz u výletu. Základní jazykové mutace CS / EN / DE
používají sdílený překladový modul. Překládají se nové stránky, navigace,
základní formulář výletu a zastávky; stávající specializované moduly (účty,
doklady, garáž, rozpočty, offline deník, lokální přihlášení, některé chybové
hlášky atd.) zůstávají zatím česky. Uživatelská data a české interní typy se
nemění. Jazyk je preferencí prohlížeče, nikoliv součástí výletu.

## Varianty a zajímavá místa

Využíváme existující OSRM/Valhalla směrovací engine i účetní model. Šest voleb
zahrnuje aktuální pravidla, preferenci dálnic, vyhnutí se mýtu, dálnicím,
dálnicím+placeným úsekům a automatickým trajektům. Vlastní trajekty jsou
zachovány. Omezení musí poskytovatel potvrdit; neúspěšná varianta není
prezentována jako platná. Výpočet běží postupně pouze na vyžádání. Výsledky
jsou dočasné v otevřeném plánovači, hlavní variantu lze uložit; starší
porovnávač Příprava a pravidla nadále umožňuje ruční příplatky. Známé
rozpočtové položky se započtou, neznámé mýto není automaticky oceněno.
Několik variant se může shodovat. Výpočet neposkytuje živou dopravu.

Zajímavosti používají Overpass API / OpenStreetMap — [dokumentace
Around](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL#Relative_to_other_elements_(around)).
Zvolte vypočítanou stávající trasu, úsek nejvýše 150 km, typ (památky,
muzea, příroda, atrakce) a toleranci 2/5/10 km vzdušně. Zjednodušená
silniční geometrie, bez ručně modelovaných trajektových úseků, se předá
veřejné službě jen na vyžádání. Výsledky jsou omezené a neúplné.
Před vložením ověřte zdroj, provoz a přístup. Offset není délka silniční
objížďky. Vložení zachovává vlastní pravidla rozdělené etapy, zruší starý
výpočet a nepřeruší ruční trajekt. Mapy © OpenStreetMap contributors.

## Počasí a alternativní termíny

[Open-Meteo Forecast API](https://open-meteo.com/en/docs) — denní předpověď
až na 16 dní, CC BY 4.0 (vyžaduje atribuci). Veřejné API bez klíče pro
nekomerční využití v jeho limitech; pro jiné využití dodržte podmínky
poskytovatele. Na vyžádání odešleme zaokrouhlené souřadnice až osmi
reprezentativních posledních zastávek jednotlivých dní, u delšího výletu
vzorkovaných v jeho průběhu. Denní minimum/maximum, srážky, pravděpodobnost,
nárazy větru, kód počasí; ne hodinové počasí za jízdy po celé trase.
Vzdálené termíny nemají skutečnou předpověď. Historické klimatické normály
nejsou v této verzi. Posun začátku ±0/3/7 dní zachovává délku výletu.
Skóre = průměr (2× srážky v mm + pravděpodobnost / 10 +
max(0,nárazy km/h−35)/10 + 10 při bouřce); nižší je příznivější podle
této orientační heuristiky. Jen termíny, které mají všechna vybraná
denní data, mohou být porovnány. Bez počasí se doporučení nevymýšlí.
Změna termínu mění pouze plánovaný začátek a konec; rezervace, trajekty,
skutečné záznamy a známky se neposouvají, musí být ručně zkontrolovány.

## AI – bez klíče nebo vlastní model

1. Spočítejte varianty, vyhledejte POI, načtěte počasí podle potřeby.
2. V AI návrzích vytvořte zadání, zkontrolujte přesný obsah v náhledu.
   Export TXT nebo kopírování umožní použít libovolný AI nástroj.
   Samotný export nic neodesílá. Obsahuje názvy zastávek, plánované termíny,
   souřadnice zaokrouhlené na tři desetinná místa, nalezené POI, odhady
   celkového rozpočtu variant a možnosti termínu. Názvy mohou být citlivé,
   zkontrolujte před sdílením. Neobsahuje kontakty, cestující, fotografie,
   doklady, rezervace, přístupové údaje, skutečné GPS ani poznámky.
3. Vložte JSON odpověď nebo importujte JSON soubor. Kontrola ověřuje verzi
   plánu, seznam skutečně nalezených OSM identifikátorů a jejich etapy,
   vypočítané varianty, termíny kryté předpovědí a zakázané trajekty.
   Neověřené nápady jsou jen texty; AI nemůže vložit smyšlený bod, mazat
   záznamy ani přepsat celý výlet. Změny potvrzujete ručně, jednotlivě
   nebo přidáním všech ověřených POI z jednoho návrhu. Změna plánu vyžaduje
   nový výpočet a nové zadání. Návrhy nejsou uložené po opuštění stránky.

Volitelně lze lokálnímu správci připojit vlastní server s rozhraním
Chat Completions, např. [Ollama](https://docs.ollama.com/api/openai-chat-completions).
Model musíte mít nainstalovaný/spuštěný. Příklad Windows PowerShell před
spuštěním RoadAtlas (název modelu nahraďte skutečně dostupným modelem):

```powershell
$env:ROADATLAS_AI_URL = "http://127.0.0.1:11434/v1/chat/completions"
$env:ROADATLAS_AI_MODEL = "vlastni-model"
node .\local-server.mjs
```

HTTPS poskytovatel může navíc vyžadovat klíč v prostředí spuštěného procesu
`ROADATLAS_AI_API_KEY`; nikdy ho neukládejte do repozitáře, JS klienta,
databáze ani zálohy. Server používá pevně nakonfigurovanou URL, žádnou URL
z požadavku, bez přesměrování; HTTP povolí jen loopback. AI přístup je
vypnutý ve výchozím stavu a ve cloudové Site. Lokální AI podporuje pouze
správce (s právem editace aktuálního prostoru); běžný uživatel může použít
export/import. Volání vyžaduje potvrzení, poskytovatel může účtovat náklady.
Kompatibilitu konkrétního modelu ověřte — musí vracet JSON objekt a podporovat
ne-streamované chat completions. Aplikace sama žádný model neinstaluje.

## API (verze 1)

- `GET /api/advisor?workspace=mine&trip=<tripId>&lang=cs`: odpověď
  `{ context, providerEnabled }`. Čte pouze uložený plán oprávněného prostoru.
  K výsledkům POI, počasí a variant z prohlížeče slouží exportovaný balíček.
- `POST /api/advisor?workspace=mine`: JSON
  `{ action:"validate", trip, context, proposal }` nebo
  `{ action:"analyze", trip, context, consent:true }`.
  Vrací `{ proposal }` nebo chybu. Ani jeden příkaz nezapisuje do DB.
  Při analýze server sám znovu načte plán, nepřebírá od klienta jeho údaje.
  Výsledky vyhledávání a počasí v balíčku jsou klientské podklady,
  nikoli samostatně ověřené serverem; uživatel je musí zkontrolovat.
- Vše vyžaduje existující ověřenou relaci a oprávnění k prostoru,
  `X-RoadAtlas-Account` chrání proti změně účtu. Cross-origin požadavky
  jsou odmítnuté. Žádné anonymní API, nový servisní token ani veřejný GPS přístup.
  Pro automatizaci mimo UI by bylo třeba samostatné bezpečné přihlášení/párování.
- Formát návrhu:
  `{"version":1,"planToken":"plan-…","summary":"…","additions":[{"poiId":"osm-node-123","afterIndex":0,"reason":"…"}],"variant":null,"dateStart":null,"ideas":[]}`
  Token je značka verze plánu, nikoli přístupový token. `afterIndex` je nulový
  index začátku původní silniční etapy. Povolené varianty/body/termíny pouze
  z kontextu, bez neznámých polí. Limit 12 vkládaných bodů, 100 celkem.

## Testy a přechod

`node scripts/advisor-test.mjs`: modelové testy variant, POI, počasí, AI,
jazyků, vložení a zachování pravidel. Lokální `node verify-local.mjs`
používá izolovanou DB a syntetický lokální HTTP model; zkouší autentizaci,
izolaci, minimalizaci dat, ověření, souhlas a nezměněný stav. Žádné placené
volání. Skutečné veřejné mapové a meteorologické služby a konkrétní vlastní
AI model závisí na dostupnosti, praktický test je potřeba u uživatele.

Bez změny schématu SQLite. Při aktualizaci zastavte starý server, zazálohujte
a přeneste celou složku data/ do nové instalace místo dodané prázdné.
