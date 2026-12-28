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
