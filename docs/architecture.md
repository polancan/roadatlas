# RoadAtlas – architektura a rozšiřitelnost (V17)

## Kompatibilita a hranice modulů

V14 nemění formát existujícího JSON stavu V1 ani jeho revizní synchronizaci.
Starší výlety, vozidla, fotografie, účtenky a offline deník zůstávají ve stejném
úložišti. Nové moduly mají vlastní schéma, službu, API a UI v app/features,
app/api a db/schema.ts. Drizzle generuje pouze dopředné migrace; již aplikované
migrace se nikdy nemění. Každý profil/pravidlo je ukládán a kontrolován nezávisle
na ostatních záznamech. Konflikt vrací 409, nikoli tichý přepis.

- planning: scope + kind + id; typované validované hodnoty s version; kind
  odděluje profil vozidla, výletu a pravidlo. Odkaz na stávající výlet/garáž
  je ID, nikoli název či kopie objektu.
- documents: metadata v D1, obsah v privátním R2; klíč obsahuje hash prostoru
  a náhodné ID. Pouze vlastník prostoru; stahování jako příloha, bez vykreslení
  libovolného PDF/HTML. Koš a trvalé odstranění s mezistavem pro opakování.
- API: společné access()/roles, same-origin a no-store; žádný veřejný přístup k
  GPS nebo přílohám. Hostovaný web používá stávající ověřování. Lokální build
  podporuje více účtů od V16, výchozí režim na loopback; V19 přidává výslovný LAN gateway, není vhodný jako veřejný server.

## Budoucí pravidla a jejich životní cyklus

Pravidla jsou data, nikoli podmínky rozeseté v UI. Podmínky jsou AND mezi
skupinami a OR uvnitř seznamu. Výsledek possible / unknown / excluded označuje
pouze shodu s ručně zapsanou podmínkou. Neznámý údaj nikdy nepotvrzuje povolení.
Země průjezdu jsou ručně vybrány, oblast je zatím text. Zdroj a datum jsou
deklarované uživatelem, kontrola 90 dnů je pouze upozornění, nikoli ověření
správnosti. Žádná výchozí právní pravidla se nedodávají.

Budoucí poskytovatelé mohou dodat pravidla stejným validovaným typem (oddělený
import, evidence zdroje, jurisdikce, verze, platnosti a licence); geometrii
zón a úseků ukládat jako oddělené entity. Přidání např. výjimky pro veterány,
místní povolení, emisní třídu konkrétního typu či pravidlo pro táboření
vyžaduje novou verzi podmínek + převod staršího záznamu, ne přepis databáze
výletů. Rozšíření trasovací služby použije samostatný adaptér; nynější OSRM
zůstává nedotčen. Chybějící legální údaje nesmějí být interpretovány jako
ověřený průjezd. Kombinace soupravy používá vlastní rozměry a hmotnost.

## Export a migrace

Původní záloha JSON se nemění. Plánovací JSON má formát roadatlas-planning-v1
a importuje pouze nové záznamy v jedné transakci; nejdříve obnovit hlavní JSON,
pak plánovací JSON. Kopie výletu ze starého jádra automaticky nekopíruje nové
profily/pravidla. Dokumenty a fotografie jsou binární přílohy mimo JSON.
Na lokálním počítači je kompletní konzistentní záloha složky data možná po
vypnutí serveru; přílohy i DB musí být zálohovány společně. Hostovaná kompletní
binární záloha, hromadná obnova a bezpečné párování nativního klienta jsou další
samostatné etapy. Nové moduly vyžadují připojení; existující offline deník se nemění.

Další architektonický krok: postupně přesunout i staré souhrnné JSON entity
do samostatných tabulek s transakčním importem, kompatibilním read/write
adaptérem, per-entity revizemi, idempotentní offline frontou a testovaným
rollbackem. Stávající limit velikosti hlavního JSON se V14 nemění. Před
každou změnou schématu testovat migraci ze staré DB a obnovu ze zálohy.

Lokální balíček V14 obsahuje navíc skripty BACKUP_RoadAtlas.cmd /
RESTORE_RoadAtlas.cmd. Záloha je adresářový snapshot celé složky data
se SHA-256 manifestem, nikoli neúplný JSON nebo přenosný soubor ZIP.
Během kopírování je databáze zamčená proti spuštění nového lokálního serveru.
Obnova nejprve ověří všechny soubory, zkopíruje je do dočasné složky a
přejmenováním zachová předchozí data (data.before-restore-*). Při migraci
z V13 musí být původní proces zastaven ručně; starší vydání tento zámek
neznalo. Zálohy obsahují osobní data a nejsou šifrované samotnou aplikací.

## V15 – geografické a expediční plánování

Nové typy existujícího repozitáře `road_atlas_planning_records`:
`zone` má stejné ID jako vlastní pravidlo, `journey` stejné ID jako výlet.
Schéma D1 se nemění, při aktualizaci není potřeba znovu provádět migraci.
Při importu musí být vazby na vozidla/výlety a pravidla platné; pravidlo
a odpovídající zónu je možné vytvořit společně v atomickém importu.
V14 plánovací JSON v1 je stále podporovaný; JSON s novými druhy má formát
roadatlas-planning-v2. Starší verze V14 neumí tyto nové typy číst – před
případným downgrade obnovit odpovídající starší snapshot, ne používat
novější databázi ve staré aplikaci. Hlavní JSON a dokumenty jsou beze změny.
Záznam je omezen na cca 63 kB hodnot a prostor na 500 záznamů / 10 MB
hodnot; 12 MB limit importu kompaktního exportu. Velké geometrie je nutné
zjednodušit před importem; staré záznamy se nemigrují ani nepřepisují.

- `expedition/model.ts`: validace zón, GeoJSON, míst, paliv, cen a příplatků.
  Podpora až 1 200 bodů Polygon/MultiPolygon, bez datové hranice, včetně
  vnitřních prstenců. Ruční obdélník je orientační, nikoli oficiální hranice.
  Není plný GIS validátor topologie. `geometry.ts` porovnává uloženou
  zjednodušenou geometrii po silnici (trajekty vylučuje) a aproximuje
  vzdálenost místa od trasy. Nenahrazuje přesný průjezd/geofencing.
- `osm.ts`: samostatný adaptér veřejných mapových dat Overpass. Jen na
  stisk tlačítka se odešlou zaokrouhlené souřadnice vybrané zastávky nebo zvoleného kilometru silniční trasy,
  poloměr 2/5/10/20 km a typ hledání, nikoli jméno výletu, osobní údaje nebo
  GPS historii. Dílčí výsledky/časový limit/chyby se označí; žádné dotazy na
  pozadí nebo hromadné stahování. OSM zóny jsou jen bodoví kandidáti,
  oficiální geometrii a podmínky zadává uživatel. Neověřená data neudělují
  povolení k vjezdu/parkování/kempování ani nezaručují dostupnost paliva.
- `planner.ts`: alternativní trasy přes stávající route-engine; ruční
  trajekty zůstávají, náklady přes splitSummary a allTripCosts včetně
  známek, ruční příplatky jsou pouze srovnání. Použití varianty aktualizuje
  plánovanou trasu až po potvrzení a kontrole podpisu. Skutečné jízdy a
  náklady se nemění. Vložení místa nesmí rozdělit vlastní trajekt.
- Plán tankování je samostatný od evidence plná–plná. Výpočet na grafu
  kompatibilních kandidátů používá dostupný dojezd, rezervu, spotřebu,
  ručně zadané ceny/kurzy (jinak vlastní odhad) a vzdušný odstup. Nejlevnější
  odhadované etapy nejsou navigační pokyn; skutečná zajížďka může být větší.
  Chybějící profil, palivo, geometrie nebo nedostatečný dojezd se nesmí
  interpretovat jako potvrzená cesta. Nulová silniční vzdálenost znamená
  nulový plán pohonu. L, kg a kWh jsou oddělené jednotky.
- Nadále funguje záloha kompletní lokální databáze + souborů z V14. Nové
  údaje nejsou v offline cestovním deníku; vyžadují dostupné API.
- Další adaptér: autoritativní registr zón s licencí, geometrií a platností,
  data poskytovatelů cen a ověřené silniční zajížďky. Nepřidávat do
  stávajícího směrování bez ověřitelného pokrytí.

## V16 identity and contact boundary
A single additive migration adds private, revision-checked profiles keyed by the trusted authenticated ID. Existing email invitations become bound to the stable ID once claimed, so identity is not inferred from user-entered contact email. The directory starts from an authorized workspace; only consenting bound members/owner can be selected. Home addresses and emergency data are excluded server-side. Participant contact cards are optional nested data in the original v1 trip format and are not an authorization source. Cross-workspace copy strips contact and account links.

Local authentication runs exclusively in the distribution wrapper (`local/local-entry.js` + `local/local-auth.mjs`), not in the hosted Next/Vinext routes. It binds to loopback, strips forged identity headers, requires same-origin JSON mutations, PBKDF2-SHA256 salted passwords (600,000 iterations), hashed random tokens, expiring HttpOnly SameSite=Strict cookie sessions, and expiring one-time admin invitations. The legacy administrator ID and scope are preserved. The local auth tables are migrated additively; they stay empty on hosted Sites. Local backup is a whole-directory snapshot, so account hashes, tokens, profiles and contacts are sensitive. Offline browser data intentionally remain readable without Internet on a trusted device; explicit logout clears a clean copy and online journal access checks the identity. No promise of isolation against other people with OS/browser-profile access.


## V17: lokální e-mailový subsystém

Node SMTP runner je nezávislý na webovém Workeru, výletových datech a
poskytovateli SMTP. Zpracovává deduplikovanou frontu v SQLite, zatímco
loopback Worker pouze validuje oprávnění a ukládá události/nastavení.
Klíč šifrování je součástí privátního datového adresáře. Hosted build
neimportuje SMTP knihovnu ani lokální autentizátor. Lokální migrace jsou
oddělené od Drizzle schématu hosted Site. Viz [SMTP dokumentace](smtp.md).

## V19: lokální síť (pouze lokální distribuce)
`local/lan-config.mjs` volí jednu konkrétní privátní IPv4 a její masku z OS;
`local/lan-proxy.mjs` je opt-in streaming HTTP(S) gateway na tomto rozhraní.
Přijímá jen klienty s privátní IP ve stejné podsíti a přesnou autoritu/Origin.
Loopback Worker poslouchá na ephemerálním portu a gateway mu předává náhodný
jednorázový procesní token (neodesílá se klientovi). Worker rekonstruuje
kanonickou externí URL až po ověření tokenu, zachovává SameSite/CSRF i role;
cookie je při HTTPS Secure. Identita z klientských hlaviček se nepřijímá.
První nastavení správce je možné pouze v původním výchozím režimu.
Žádná změna DB/migrací ani hostovaného webu; certifikáty jsou mimo zdrojové
kódy. Skutečný klientský IP/subnet je ověřen na TCP spojení, nikdy podle
forwarded hlavičky. [Návod k LAN](lan.md).
