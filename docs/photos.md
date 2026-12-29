# V21.2 – automatické zařazení podle dne výletu

Datum pořízení se načítá z EXIF (i při importu ze ZIP); v detailu lze
opravit samotné datum a volitelně čas. Den se dopočítá podle již přiřazeného
výletu, nikoli podle GPS nebo data nahrání. Vyžaduje platný začátek i konec.
Den 1 je datum odjezdu, den N = rozdíl kalendářních dat + 1. Datum v EXIF
se nepřevádí do jiného časového pásma, takže přechod letního času výpočet
neovlivní. Konec cesty je zahrnut. Pokud chybí datum/termín nebo je snímek
před či po termínu, zobrazí se příslušná skupina, nikoli vymyšlený den.
Itinerář má limit 365 dní; snímky mimo tento limit jsou označeny samostatně.

- Výchozí seskupení Fotografie: podle dne výletu, odděleně pro každý výlet.
  Zachovány jsou možnosti podle data pořízení, typu a bez seskupení.
- Filtr den výletu mění galerii i mapu fotografií. Při zobrazení všech výletů
  filtr den N zobrazí den N u všech vybraných výletů.
- U jednotlivých dní itineráře je počet fotografií jako odkaz do galerie
  daného dne; vybraný den filtruje i fotografie na mapě itineráře, nemění
  ovšem naplánovanou silniční trasu.
- Přidání fotografie jako skutečné zastávky předvyplní vypočtený den.
  Pokud jej nelze určit, je nutné vyplnit den ručně; žádné automatické
  přepisování již uložených zastávek.
- Výpočet je odvozený, není přidán sloupec do DB. Dříve nahrané snímky se
  automaticky zařadí po otevření galerie; úprava termínu či data snímku
  se projeví okamžitě. Fotografie a originální EXIF se nemění, přiřazený
  výlet se sám nepřepíná. Skutečné datum odlišné od termínu zkontrolujte
  nebo upravte termín výletu.

Test: `node scripts/photo-batch-test.mjs`, v časových pásmech Praha
a Honolulu (kalendářní dny, přestupný rok, DST, chybějící GPS, datum,
chybný termín, snímek mimo termín, více výletů, filtr a editace termínu).
Původní import JPEG/HEIC a ZIP, databáze a oprávnění beze změny.

# V21.1 – import velkých alb z iPhonu

Pokud tlačítko Přidat/Hotovo v systémovém výběru Fotek nereaguje, webová
aplikace ještě nemá soubory: nejedná se o limit 300 na serveru. Menší dávky
(orientačně 30–50 fotografií, podle telefonu) jsou první možností. Výlet
může obsahovat více než 300 fotografií.

Alternativní postup:
1. Ve Fotkách vyberte album nebo snímky, přes Sdílet zvolte Exportovat
   neupravené originály, pokud je tato volba dostupná, do nové složky v
   Souborech. U iCloud fotografií může být nutné nejprve stáhnout originály.
2. V Souborech podržte složku a zvolte Komprimovat. Vyžaduje volné místo na
   zařízení. Větší album rozdělte do samostatných archivů do 2 GiB.
3. RoadAtlas → Fotografie → výlet → Import ZIP. Aplikace načte adresář ZIP,
   zobrazí počet snímků a dalších přeskočených položek. Potvrďte import.
4. Fotografie jsou čteny, ověřeny CRC a odesílány jednotlivě. ZIP se neposílá
   na server a nezapisuje se na disk. Původní EXIF se nemění, GPS závisí na
   skutečné přítomnosti metadat a jejich čitelnosti. Live Photo videa, AAE,
   skryté pomocné položky a nepodporované přípony se přeskočí.
5. Maximálně 20 MiB na obrázek, 300 fotografií na jednu dávku (zbytek ve
   frontě), 2 GiB na ZIP, 5 000 položek. Běžné uložené či DEFLATE ZIPy jsou
   podporovány; nikoli šifrované, vícedílné nebo ZIP64. Komprimované položky
   vyžadují moderní prohlížeč s DecompressionStream(deflate-raw). Pokud
   prohlížeč formát nepodporuje, rozbalte ZIP v Souborech a nahrajte menší dávky.
6. Fronta zůstává jen v otevřené stránce. Po přerušení před odesláním lze
   pokračovat i aktuálním souborem; u nepotvrzeného odeslání nejprve zkontrolujte
   galerii. Nepotvrzené soubory se automaticky neopakují.

Testy: syntetický ZIP s 271 fotografiemi (stored i DEFLATE), shoda
originálních bajtů, přeskočení dalších přípon a pomocných položek, CRC,
omezení rozbalení, poškozený a šifrovaný archiv, pokračování před odesláním.
Skutečný systémový výběr iOS a archiv z konkrétního telefonu vyžadují
praktický test. Bez změny schématu databáze nebo API fotografií.

# V20 – hromadná galerie a zpracování fotografií

1. Otevřete Fotografie, vyberte výlet a až 300 souborů (max. 20 MiB každý).
   Počet fotografií na výlet není tímto limitem omezen. Pokud vyberete více,
   přebytek zůstává ve frontě, kterou lze pokračovat po dokončení dávky.
2. Soubory se odesílají postupně; ukládají se nezávisle včetně původních dat.
   Náhled se vytváří po jednom souboru, galerie se aktualizuje po 15 snímcích.
   Při výpadku se zbytek fronty zastaví, již potvrzené snímky zůstávají uloženy.
   U nepotvrzeného požadavku ověřte galerii před opakováním konkrétního souboru
   (server jej mohl uložit); automatické opakování by mohlo vytvořit duplicitu.
   Fronta je v paměti otevřené stránky, není garantovaná po zavření prohlížeče.
   Na telefonu ponechte aplikaci otevřenou, ideálně na stabilní Wi-Fi.
3. Galerie řadí podle skutečného data pořízení z EXIF (ne podle času nahrání);
   bez data mají zvláštní skupinu. Lze seskupit po dnech nebo podle typu/GPS,
   filtrovat výlet, GPS, kandidáty na screenshot či doklad a hledat název/místo.
   Rozpoznání screenshotů je opatrná heuristika názvu a PNG bez GPS/data,
   nikoli spolehlivá detekce obsahu. Jiné screenshoty mohou být v „Bez GPS“.
4. V detailu snímku lze opravit datum, popis a GPS ručně, klikem do mapy,
   převzít GPS skutečné nebo plánované zastávky nebo vybrat polohu jiné
   fotografie stejného výletu a dne, pořízené nejvýše 30 minut před/po.
   Návrhy nejsou důkazem stejného místa; polohu potvrzuje uživatel.
   Původní EXIF v souboru se nepřepisuje.
5. „Načíst rezervaci z obrázku“ použije lokální OCR s češtinou a angličtinou
   a existující parser potvrzení. Výsledkem je editovatelný koncept pobytu;
   žádné ubytování ani náklady nevzniknou bez ručního uložení. Text OCR/PIN
   se automaticky neukládá. Nečitelné či chybějící údaje doplňte ručně.
6. Lze smazat jednotlivý snímek nebo zaškrtnout více zobrazených snímků
   a potvrdit nevratné smazání jejich originálů a náhledů. Filtr určuje
   rozsah výběru. Smazání snímku nemaže pobyty ani itinerář.
7. V prostorech pouze pro čtení není upload ani editace povolena;
   server nadále ověřuje uživatele a oprávnění ke každému souboru.
   Úložiště je soukromé; není součástí veřejného repozitáře.

V20 nemění schéma databáze. Pro přechod zastavte starý server, zazálohujte
celou složku data/ a zkopírujte ji do nové instalace místo prázdné.
300 snímků po 20 MiB může zabrat až přibližně 5,86 GiB plus náhledy.
Na hostované Site se uplatní dostupná kvóta úložiště a síťové limity.

Testy: `node scripts/photo-batch-test.mjs` (fronta, typy, návrhy, parser),
`node lan-test.mjs` v lokálním balíčku (300 testovacích JPEG požadavků,
oprava GPS, smazání, ochrana účtu, TLS a mapy). Reálné fotografie, rozpoznání
různých screenshotů a mobilní uspávání prohlížeče vyžadují praktický test.
