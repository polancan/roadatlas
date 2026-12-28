# RoadAtlas V17 – lokální SMTP, registrace a notifikace

V17 doplňuje **lokální** instalaci RoadAtlasu o transakční e-maily. Veřejný
GitHub obsahuje jen zdrojové soubory. Soukromá ChatGPT Site nadále používá
ChatGPT identitu a její Worker neposílá e-maily přes SMTP. Tento modul
nevyžaduje placené API, vlastní mail server ani příchozí připojení z Internetu.

## Rychlé nastavení (Gmail)

1. Vytvořte samostatný účet pro RoadAtlas (např. roadatlas.notifications@gmail.com,
   pokud je volný). Nepoužívejte své hlavní osobní heslo.
2. Aktivujte dvoufázové ověření účtu Google. Vytvořte heslo aplikace na
   https://myaccount.google.com/apppasswords (dostupnost závisí na nastavení účtu).
3. Spusťte RoadAtlas Local. Přihlaste se jako spravce a otevřete **Můj účet →
   Nastavení e-mailů a notifikací** (samostatná karta prohlížeče). Přímá adresa
   v lokálním prohlížeči: http://127.0.0.1:8787/local-mail.
4. Nastavte SMTP server, port 587, STARTTLS, celé jméno účtu jako uživatele,
   vygenerované heslo aplikace (bez mezer), stejný e-mail jako odesílatele,
   libovolný zobrazovaný název a konzervativní denní limit (výchozí 100).
   Zaškrtněte Povolit odesílání a uložte.
5. Zadejte vlastní adresu jako testovacího příjemce a odešlete test.
   Za několik sekund obnovte historii. Stav Přijato SMTP není potvrzením doručení:
   zkontrolujte skutečnou schránku i spam. Autentizace Gmailu vyžaduje uživatelský
   účet a nebyla testována s reálnými přihlašovacími údaji.
6. V sekci Moje notifikace zadejte svou adresu (správce má rezervované lokální
   jméno spravce, ne skutečnou schránku) a volitelně zapněte připomínky.
   Běžný účet používá neměnnou registrační adresu; kontaktní karta ji nepřepisuje.

| Poskytovatel | Server | Port / šifrování | Přihlášení |
|---|---|---|---|
| Gmail | smtp.gmail.com | 587 STARTTLS / 465 TLS | celé jméno účtu, heslo aplikace |
| SMTP2GO | mail.smtp2go.com | 587 STARTTLS / 465 TLS | samostatné SMTP credentials |
| Brevo | smtp-relay.brevo.com | 587 STARTTLS / 465 TLS | SMTP login a SMTP key |
| Jiný SMTP relay | dle správce | dle správce, povinné TLS | uživatel a SMTP heslo |

SMTP2GO vyžaduje při registraci adresu na vlastní/pracovní doméně; u Brevo
ověřte odesílatele a autentizaci domény. Limity a podmínky se mění. Vždy
používejte ověřenou adresu odesílatele a povolenou cestu k SMTP serveru.
Nepovolujte nešifrovaný SMTP ani vypínání kontroly certifikátů.

Dokumentace poskytovatelů:
- Google: https://support.google.com/accounts/answer/185833
- SMTP2GO: https://support.smtp2go.com/hc/en-gb/articles/223087627-SMTP-Settings
- Brevo: https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP

## Co funguje

- Admin může vytvořit registrační pozvánku; při povoleném SMTP se kód zařadí
  do fronty. Kód stále lze předat ručně. Platnost 7 dní, jednorázové použití.
  Po úspěšné registraci lze zaslat potvrzení. Ruční předání pozvánky není
  nezávislým důkazem vlastnictví e-mailu; zadání adresy ovládá důvěryhodný správce.
- Běžný uživatel může na přihlašovací stránce vyžádat obnovení hesla.
  Jednorázový kód zasíláme jen na registrační adresu, platí 30 minut;
  po použití se ukončí staré relace. Odpověď žádosti je stejná pro neznámou
  adresu. Rezervovaný správce spravce nemá e-mailovou obnovu.
- Připomínky (opt-in každého účtu): odjezd do 7 dnů, rezervované ubytování
  do 3 dnů, platnost známky do 7 dnů. Jedna zpráva na událost, uživatele a datum.
  Soukromý atlas je dostupný jen vlastníkovi; ve společném prostoru dostanou
  připomínku odjezdu vlastník a registrovaní členové explicitně propojení
  s účastníky výletu. Ubytování/známky dostává vlastník prostoru.
  Neposíláme automatické zprávy na neověřené kontakty z výletu.
- Admin: SMTP nastavení, tlačítko testu, vypnutí, vymazání uložených údajů,
  stav fronty, pokusy, opakování a zrušení. Vlastní předmět, úvod a společný
  podpis zprávy. Povinné registrační kódy a termíny nelze odstranit šablonou.
- Fronta běží na Node serveru i při zavřeném prohlížeči (server musí běžet).
  Doručování každých 5 sekund, kontrola připomínek přibližně každou minutu.
  Při vypnutém SMTP se nové plánované notifikace negenerují; již zařazené
  čekají až do opětovného zapnutí nebo expirace.
- Přesné deadline storna, automatické e-maily o změnách itineráře,
  vyúčtování a nezaplacených nákladech nejsou v této verzi implementovány.
  Storno dosud nemá samostatné strukturované datum; není odhadováno z poznámek.

## Zabezpečení, fronta, aktualizace

- Nová migrace `local/migrations/0006_local_mail.sql` je pouze pro lokální
  runtime. Nemění existující JSON export, výlety, GPS ani digitální doklady.
  Neměňte staré SQL migrace. `scripts/package-local.mjs` kopíruje lokální migraci
  navíc ke stávajícím Drizzle migracím.
- SQLite obsahuje konfiguraci, opt-in a frontu. Heslo SMTP a text čekajících
  e-mailů jsou šifrované AES-256-GCM klíčem `data/.mail-key`; vlastní klíč je
  vytvořen při prvním spuštění, na Unixu režim 0600. Klíč i DB tvoří společný
  důvěrný celek, nejde o ochranu před správcem počítače. Na Windows nastavte
  odpovídající NTFS oprávnění složky data. Klíč není přístupný přes API.
- File-based zálohy jsou soukromé (obsahují klíč, metadata, kontakty a DB);
  nezahrnujte je do GitHubu, ani je nesdílejte. JSON export výletu neobsahuje
  SMTP konfiguraci ani frontu. Po obnově nástrojem RESTORE je SMTP vypnuto,
  staré nedokončené zprávy jsou zrušeny, reset kódy zneplatněny; zkontrolujte
  nastavení a teprve poté odesílání znovu povolte. Při ručním kopírování staré
  složky data jde o přenos celé instalace (včetně původní fronty).
- SMTP transport Nodemailer v serverovém Node procesu, ověřený TLS 1.2+ a
  bez přístupu k souborům/URL z obsahu. Pouze správce nastavuje host, port
  a přihlašovací údaje. Odchozí SMTP nesmí být dostupné nepřihlášeným uživatelům.
- Před odesláním ověřujeme platnost pozvánky/reset kódu či aktuální členství,
  opt-in a termín připomínky. Fronta má postupný retry (max. 5 pokusů),
  limit za posledních 24 hodin, expiraci a deduplikaci. Trvalé SMTP 5xx či
  chybná autentizace se neopakují automaticky. Historie se uchovává 90 dní
  od expirace; úspěšně odeslaný obsah se odstraní. Přerušené odeslání je
  nejisté: SMTP není transakčně idempotentní. Ruční retry může vytvořit duplikát.
- Výchozí server poslouchá jen 127.0.0.1; V19 nabízí výslovný [LAN režim](lan.md). Kódy fungují bez veřejné URL;
  tvůrce účtu musí příjemci umožnit přístup k místní instalaci. Nevystavujte
  tento runtime do veřejného Internetu ani LAN pouhou změnou bind adresy.
  Síťová víceuživatelská instalace bude vyžadovat zvláštní autentizované
  nasazení s HTTPS a odpovídající ochranou session/CSRF/rate-limit.

## Testy a vývoj

Z repozitáře: `npm ci`, `npm run build`, poté
`node scripts/package-local.mjs ../RoadAtlas_Local`. V připravené složce spusťte
`npm ci`, `node verify-local.mjs`. Pro SMTP integraci navíc
`node mail-test.mjs` (vyžaduje OpenSSL v PATH pro jednorázový lokální testovací
certifikát; nevytváří žádnou skutečnou zprávu na Internetu). Test používá
skutečný Nodemailer SMTP přes lokální TLS a syntetické adresy example.test.
Výsledky jsou v konzoli. Skutečné připojení k Gmailu či jinému poskytovateli
ověřte tlačítkem testu až ve své instalaci.

Moduly: `local/mail-core.mjs` (validace, šifrování, generování kandidátů),
`mail-worker.mjs` (autorizované API, pozvánky/recovery),
`mail-page.mjs` (lokální UI), `mail-runner.mjs` (fronta, scheduler,
transport). Pro další druhy událostí přidejte stabilní event key, expiraci
a kontrolu oprávnění těsně před odesláním. Hosted API ani veřejný GPS endpoint
se touto změnou nevytváří.
