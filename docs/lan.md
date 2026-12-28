# V19 Local – přístup z telefonu ve stejné síti

V18 měla dvě záměrné zábrany: server naslouchal jen na loopback a ověřoval
Host. V19 přidává výslovný LAN režim bez změny webové aplikace, databáze,
účtů, rolí, SMTP ani hostované Site. Přístup z Internetu není podporován.

## 1. Aktualizace a první spuštění
1. Zastavte starý server pomocí Ctrl+C a počkejte na skončení. Zazálohujte
   **celou složku data** (databáze, fotografie, SMTP klíč). Rozbalte nové vydání
   do nové složky a v ní nahraďte prázdnou složku data původní zastavenou kopií.
2. Pokud správce dosud neexistuje, spusťte `START_RoadAtlas.cmd` a nastavte
   heslo v prohlížeči na `http://127.0.0.1:8787/`. Potom server zastavte.
   Prvotní založení správce přes LAN je zakázáno.
3. Pro dočasný test v důvěryhodné domácí síti spusťte
   `START_RoadAtlas_LAN.cmd`. Potvrďte A. Server zvolí jedinou vhodnou
   privátní IPv4 adresu. Standardní port je 8787.
4. Adresu vypsanou v konzoli (např. `http://192.168.1.50:8787/`)
   otevřete na telefonu i počítači. Připojte je ke stejné IPv4 podsíti
   (ne hostovská Wi-Fi), přihlaste se stejným účtem nebo pozvaným uživatelem.
5. Vyberte výlet → Fotografie → Vybrat fotografie. Zvolte snímky z galerie.
   Originály do 20 MB se ukládají do stávajícího privátního úložiště.
   GPS/datum se načtou z metadat, pokud jsou zachována. Některé telefony
   při výběru souboru mění formát nebo odstraňují polohu; náhled HEIC závisí
   na podpoře prohlížeče, originál může být dostupný i bez náhledu.

Výchozí start zůstává výhradně lokální. LAN je jednorázový startovací režim,
ne trvalé otevření portu. Oba režimy používají stejné soubory data, nelze je
spustit současně nad jednou databází.

## 2. Síť a firewall
Při více adaptérech (VPN, Wi-Fi, Ethernet, virtuální sítě):
```bat
node local-server.mjs --list-lan
START_RoadAtlas_LAN.cmd --bind 192.168.1.50
START_RoadAtlas_LAN.cmd --bind 192.168.1.50 --port 8788
```
Použijte vlastní adresu serveru. Linux/macOS:
```sh
./start.sh --lan --bind 192.168.1.50 --allow-http-lan
```
Server odmítne wildcard adresu a veřejné IP; ověří, že je vybraná IPv4
přiřazena reálnému místnímu rozhraní. Přijímá pouze klienty ze stejné
privátní podsítě dle masky. Pro stabilní URL si lze v routeru rezervovat
adresu DHCP. Při změně adresy přístup z telefonu zopakujte s novým URL.

Windows Firewall může port blokovat. V PowerShellu **jako správce** lze
po kontrole vlastní IP a portu vytvořit omezené pravidlo:
```powershell
New-NetFirewallRule -DisplayName "RoadAtlas LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8787 -LocalAddress 192.168.1.50 -RemoteAddress LocalSubnet4 -Profile Private
```
Příklad IP upravte. Pravidlo platí jen pro důvěryhodný profil Private a
místní IPv4 podsítě; pokud změníte port/IP, pravidlo upravte nebo odeberte.
Odebrání: `Remove-NetFirewallRule -DisplayName "RoadAtlas LAN"`.
[Návod Microsoft](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/configure-with-command-line).
Nevypínejte firewall, nechte zakázané veřejné profily a port forwarding na
routeru. Nepřipojujte aplikaci k veřejné Wi-Fi. Hostovské sítě a izolace
klientů mohou bránit spojení. Pokud funguje na serveru, ale ne na telefonu,
zkontrolujte IP, port, masku, profil sítě a izolaci Wi-Fi. Případně
z jiného Windows PC otestujte `Test-NetConnection 192.168.1.50 -Port 8787`.

## 3. HTTPS pro dlouhodobý provoz
HTTP na LAN nešifruje hesla, cookies ani fotografie. Je určen **jen pro
dočasný test** na důvěryhodné síti po výslovném potvrzení. Pro trvalé použití
připravte PEM certifikát (případně celý certifikační řetěz) a privátní PEM klíč.
Certifikát musí být platný a zahrnovat skutečnou IP v SAN typu IP Address;
vydávající CA musí být důvěryhodná na každém klientském zařízení.
Certifikáty nezahrnujte do git, ZIPu ani sdílených složek; klíč chraňte.
```bat
START_RoadAtlas.cmd --lan --bind 192.168.1.50 --tls-cert "C:\cert\server.pem" --tls-key "C:\cert\server-key.pem"
```
Otevřete `https://192.168.1.50:8787/`. Neobcházejte varování certifikátu.
Server kontroluje časovou platnost, IP SAN a shodu klíče, telefon nezávisle
kontroluje důvěru řetězu. Na HTTPS je session cookie také Secure.
Pro GPS polohu v reálném čase, přístup ke kameře přes Web API a service worker
offline režim vyžaduje mobilní prohlížeč zabezpečený kontext.
[MDN – secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts).
Samotné nahrávání existujícího souboru z galerie obvykle funguje i na HTTP.
Stávající lokální režim není server pro veřejný provoz ani pro libovolnou
reverzní proxy na IIS; pro tuto možnost je potřeba samostatně navrhnout
ověřené HTTPS originy a síťovou důvěru.

## 4. Technické detaily a testy
LAN gateway běží jen na konkrétní privátní IPv4, kontroluje TCP peer,
Host, Origin a velikost požadavku. Interní Miniflare/SQLite/R2 je stále
na loopback; proxy přidává náhodný vnitřní token, který klient nemůže
podvrhnout. Worker ověřuje token před rekonstrukcí externí URL. První
nastavení správce je zvenčí zakázáno. Oddělené relace, přístupové role,
CSRF, no-store, privátní soubory a limit 20 MB na fotografii zůstaly
zachovány. Gateway streamuje data (celý požadavek max. 24 MiB).
Není přidána nová DB migrace ani veřejné API. HTTPS je přímo v lokálním
Node listeneru, žádný placený poskytovatel.

`node lan-test.mjs` otestuje reálný lokální Worker a gateway s izolovanými
daty, skutečné multipart JPEG uploady, GPS hodnoty, stažení bajtově shodného
originálu z druhé relace, ochranu před cizím Origin/Host, neověřeným
přístupem, podvržením identity, nadlimitní velikostí a certifikát + Secure
cookie (OpenSSL v PATH). Fyzická síť a iOS/Android vyžadují ruční ověření;
testovací listener je na loopback, výběr privátních adaptérů a povolení
podsítě jsou pokryty oddělenými testy. `node verify-local.mjs` ověřuje
výchozí režim; `node mail-test.mjs` SMTP.


## 5. Mapa OpenStreetMap hlásí 403

V původní V19 LAN proxy nastavovala všechny odpovědi na
`Referrer-Policy: no-referrer`. Pro mapové dlaždice však [OSM Tile Usage
Policy](https://operations.osmfoundation.org/policies/tiles/) požaduje
pravdivý Referer z prohlížeče. V19.1 nastavuje na hlavní HTML stránce
`strict-origin-when-cross-origin`, takže při načítání mapových dlaždic
z HTTPS třetí strany je předáván skutečný origin RoadAtlasu (schéma,
host, port), nikoli URL konkrétního výletu či její parametry.
Přihlášení, API, fotografie, dokumenty a další odpovědi nadále používají
`no-referrer`. Nezměnily se bezpečnostní kontroly Host/Origin,
autentizace, oprávnění ani podmínky LAN přístupu. Nepoužíváme podvržený
Referer, strojové stahování ani proxy OSM dlaždic.

**Rychlá oprava V19:** zastavte aplikaci, nahraďte jen soubor
`lan-proxy.mjs` v kořeni nainstalovaného RoadAtlasu opravenou verzí
z `local/lan-proxy.mjs`, spusťte `START_RoadAtlas_LAN.cmd` a jednou
obnovte běžným způsobem stránku na počítači/telefonu. Databáze a ostatní
nastavení se nemění. Podrobnější alternativa: nová celá distribuce
V19.1 s přenesením zastavené složky data podle bodu 1.

Pokud blokace pokračuje, ověřte v panelu Network prohlížeče požadavek
na `https://tile.openstreetmap.org/{z}/{x}/{y}.png`: zda odesílá
`Referer` s originem RoadAtlasu, a zda hlavička hlavního HTML obsahuje
opravenou politiku. Některé doplňky ochrany soukromí mohou Referer
potlačit. OSM může mít i samostatnou blokaci nebo omezení dostupnosti;
respektujte jejich podmínky a neopakujte hromadně požadavky.
Přepínačem vrstev na mapě lze dočasně skrýt dlaždice a použít vestavěný
orientační podklad Natural Earth, včetně zastávek a již vypočtené trasy.
Nejedná se o detailní offline mapu silnic.

Regresní test `node lan-test.mjs` kontroluje skutečné odpovědi
lokálního serveru na HTTP i HTTPS, mapový dokument, přihlášení,
API, stahování fotografie, bezpečnost a nezměněné ukládání dat.
Externí OSM služba ani konkrétní blokovaná klientská IP nebyla
v testovacím prostředí znovu kontaktována.
