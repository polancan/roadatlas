# RoadAtlas – osobní cestovatelský plánovač

Česká webová aplikace pro plánování roadtripů a vedení soukromé historie cest. Veřejný repozitář obsahuje pouze zdrojový kód. Při prvním spuštění je atlas prázdný; žádné výlety, fotografie ani rezervace nejsou součástí repozitáře.

## Funkce

- Plánování výletů, zastávek a denních itinerářů, úprava pořadí a mazání zastávek.
- Mapa, vyhledávání míst, výpočet trasy po silnici a otevření navigace v Google Maps.
- Interaktivní atlas navštívených zemí, seznam nápadů a rozpočet v CZK.
- Fotogalerie s načtením GPS a data pořízení z EXIF, manuální úprava údajů a přidání místa do itineráře.
- Evidence ubytování, termínů, cen a stavů; předvyplnění z textu potvrzení rezervace a odkaz na hledání na Booking.com.
- Export a import dat ve formátu JSON (originální fotografie se zálohují samostatně).

**Plánované funkce:** import rezervací z e-mailové schránky, EML, PDF a snímků obrazovky. Přímá synchronizace osobního účtu Booking.com není implementována.

## Technologie

React, TypeScript, Vinext/Vite, Cloudflare Workers, Drizzle ORM a D1 (SQLite); R2 pro soubory fotografií. Leaflet, OpenStreetMap/Nominatim, OSRM a exifr. Externí mapové a směrovací služby vyžadují internet a jejich dostupnost a limity jsou mimo kontrolu aplikace.

## Lokální spuštění

Požadavky: Node.js 22.13+ (doporučeno aktuální LTS), npm, Git. Aplikace běží jako lokální Worker s emulací D1 a R2.

```sh
npm ci
npm run build
```

Na čistém lokálním úložišti aplikujte obě databázové migrace **jednou**, v tomto pořadí:

```sh
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_gigantic_daimon_hellstrom.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_outstanding_black_tom.sql
npm start
```

Otevřete URL z terminálu (pouze loopback `127.0.0.1`). Pro vývoj s HMR po inicializaci úložiště je k dispozici `npm run dev`. Ukládaná lokální data jsou v ignorované složce `.wrangler/state`. Kontrola typů: `npx tsc --noEmit`.

## Nasazení a bezpečnost

Původní aplikace je navržena jako **soukromý prostor pro jediného uživatele**. V původním nasazení zajišťuje autentizaci a přístupovou politiku platforma Sites. Datová API drží jeden sdílený stav a jedno úložiště fotografií; nejde o multi-tenant aplikaci. `npm start` je určeno pro lokální vývoj.

**Nevystavujte Worker přímo veřejnému internetu.** Pro vlastní vzdálené nasazení nakonfigurujte vlastní D1 a R2, aplikujte SQL migrace a zabezpečte všechny cesty včetně `/api/state` a `/api/photos` ověřeným přístupovým mechanismem (například Cloudflare Access), než aplikaci zpřístupníte. Netvrdíme, že samostatné produkční nasazení bylo ověřeno. Veřejný GitHub repozitář neznamená veřejně dostupná osobní data. Konfigurace `.openai/hosting.json` obsahuje pouze názvy vazeb a neobsahuje ID soukromé instance.

Nikdy necommitujte databáze, fotografie, obsah e-mailů, zálohy ani přístupové údaje. Při importu potvrzení ukládejte jen nezbytné údaje, nikoliv rezervační PINy, osobní či platební informace.

## Orientace ve zdrojích

- `app/page.tsx`, `app/model.ts` – hlavní plánovač a datový model
- `app/map.tsx` – mapa a itinerář
- `app/photos.tsx`, `app/photo-tools.ts`, `app/api/photos/` – fotografie a EXIF
- `app/stays.tsx`, `app/stay-model.ts` – ubytování a import potvrzení
- `app/api/state/route.ts`, `db/`, `drizzle/` – stav a databáze
- `public/data/`, `public/vendor/`, `vendor/` – mapové podklady a licence knihoven
- `worker/`, `vite.config.ts`, `scripts/` – build a lokální Worker

## Licence a externí obsah

Samostatná licence pro vlastní projekt zatím nebyla stanovena. Licence přibalených knihoven a dat jsou ponechány u příslušných souborů (zejména `public/vendor/`, `public/data/`, `vendor/` a `scripts/vite/`). Mapové podklady © OpenStreetMap contributors; zachovejte povinné atribuce. Booking.com a Google Maps jsou externí služby, nikoli součást tohoto projektu.
