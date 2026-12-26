# V18 – vyúčtování výletu
V nabídce **Rozpočet cest** vyberte výlet. Přidejte účastníky a jejich posádky.
Jednotný přehled odlišuje plán, skutečnost a nerozdělené platby.

| Kategorie | Zdroje |
|---|---|
| Palivo a dobíjení | Odhad podle silničních km a vozidel; skutečné tankování, ruční výdaj nebo dobíjení |
| Ubytování | Cena rezervace a samostatně potvrzená skutečná platba, nebo již existující ruční výdaj |
| Cestovní poplatky | Dálniční známky, mýto, trajekt, tunely a mosty, parkování, doprava |
| Ostatní | Jídlo, vstupné a další ruční výdaje |

## Rezervace a platby
Nový pobyt se automaticky promítne do plánu, pokud má přiřazený výlet,
cenu a případně kurz ČNB nebo ruční kurz. Cenu v cizí měně lze potvrdit
přepočtem; skutečně zaplacenou částku v CZK lze upřesnit (např. bankovní kurz).
Rezervace ani absolvování pobytu samo neprokazuje platbu. Vyberte plátce a
osoby, mezi které se dělí; rozdělení lze změnit i později.

Starší záznamy mají režim „vyžaduje kontrolu“: zvolte automatické zahrnutí,
propojení s existujícím výdajem za ubytování nebo pouze evidenci. Propojený
výdaj je jediným zdrojem částky, plátce a účastníků. Aplikace nesčítá stejný
propojený výdaj podruhé. Více rezervací nelze automaticky ztotožnit podle
shodné ceny nebo názvu. Při zrušení pobytu je plán nulový; případný nevrácený
storno poplatek zaznamenejte jako skutečnou platbu po refundaci, nikoliv plnou
původní cenu. Více plátců jedné rezervace evidujte jako samostatné výdaje,
automatický záznam pak vylučte nebo propojte s existujícím výdajem.

## Palivo a poplatky
- Odhad silničních kilometrů nezahrnuje trajektovou plavbu, pokud je vzdálenost
  známá. Ručně zadaný kladný plán paliva nahrazuje celkový automatický odhad,
  takže při ručním plánování zadejte plán za všechny posádky.
- Tankování má stabilní vazbu na výdaj. Odjezd s plnou nádrží není nová platba;
  skutečné náklady se berou z evidovaných nákupů. U vozidel se nový výdaj
  standardně dělí mezi jejich posádku. Při prázdné posádce je nerozdělený.
- U krátkodobé dálniční známky se účtuje celá cena a u roční poměr využitých
  dnů. Potvrzená částka se archivuje podle stávajících pravidel známek.
- Cena trajektu je jedna částka celkem za etapu, nikoli násobek počtu aut.
  Automaticky je v plánu. Zaúčtováním / rozdělením vznikne ruční položka se
  stejným stabilním ID a nahradí plán trasy. Mýto, parkování a jiné poplatky
  zadejte podle skutečné účtenky; aplikace nezjišťuje automaticky ceny ze silnic.

## Vyrovnání, export a ochrana údajů
Položky se zaokrouhlují na celé haléře a rozdělují podle osoby, extra haléře
pořadím účastníků. Plátce dostane kredit pouze pokud lze určit i příjemce
podílů; jinak je skutečnost vedena jako nerozdělená a návrh převodů je
průběžný. Saldo = zaplaceno minus podíl. Převody neprovádějí platbu.

CSV je UTF-8 s BOM, středníkem a desetinnou čárkou; textové hodnoty jsou
chráněny před interpretací jako vzorce. Tisk/PDF otevře samostatnou stránku
pro tisk prohlížeče. Součástí jsou jména účastníků a finanční položky,
nikoliv kontaktní karty. Sdílení souborů je ruční, SMTP z V17 není pro
vyúčtování automaticky použito. Ve sdíleném prostoru je přístup podle
stávajících rolí, čtenář nemůže měnit položky.

## Architektura a testy
`app/trip-costs.ts` sestavuje jednotný ledger bez duplikace zdrojů;
`app/split-model.ts` počítá souhrny a salda; `app/settlement-export.ts`
vytváří bezpečné CSV/HTML. Rezervace rozšiřuje volitelné pole `billing`;
stávající JSON formát version 1 i SQLite schéma zůstávají kompatibilní.
Rozpočet, deník, statistiky, plánovač tras a offline itinerář používají
stejný zdroj nákladů. Offline deník nové pobyty s možným konfliktem ručních
výdajů označuje jako vyžadující kontrolu.

Test: `node scripts/settlement-test.mjs`, ostatní `scripts/*test.mjs`,
`npm run build` a lokální `node verify-local.mjs`. Ručně ověřte skutečnou
tiskovou službu / stahování na cílovém zařízení.
