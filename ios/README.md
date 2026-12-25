# RoadAtlas GPS — nativní záznamník pro iPhone

První samostatná nativní část RoadAtlasu pro skutečný záznam trasy na pozadí. Webová PWA na iOS není vhodná pro nepřetržité měření polohy při zamknutém displeji nebo přepnutí do navigace. Tento projekt používá Core Location, SwiftUI a deklaruje Background Modes / Location updates. Záznam se spouští pouze výslovnou akcí uživatele, při běhu je viditelný systémový indikátor polohy.

## Sestavení na Macu

1. Stáhněte repozitář a otevřete \`RoadAtlasGPS/RoadAtlasGPS.xcodeproj\` v Xcode 15 nebo novějším.
2. Vyberte target RoadAtlasGPS, Signing & Capabilities, nastavte vlastní Team a jedinečný Bundle Identifier. V Info je přednastaveno \`UIBackgroundModes = location\`. Povolení „Location updates“ musí zůstat aktivní.
3. Připojte iPhone, vyberte jej jako cíl a sestavte Run. Případně zapněte Developer Mode podle pokynů iOS. Pro distribuci jiným uživatelům je nutný odpovídající podpis a distribuční postup Apple.
4. Při spuštění záznamu povolte „Při používání aplikace“ a přesnou polohu. Aplikace požádá iOS o průběžné měření během aktivního záznamu na pozadí. Není zapotřebí připojení k internetu.

## Použití při cestě

- Před odjezdem pojmenujte záznam a stiskněte Spustit GPS záznam.
- Přepněte do Apple Maps, Google Maps, Waze nebo jiné navigace; telefon lze i zamknout.
- Záznam lze pozastavit nebo ukončit. Po delší mezeře vznikne nový segment, vzdálenost přes tuto mezeru se nepřičítá. Body jsou průběžně ukládány do interního souboru, který je dostupný během zamčení telefonu po jeho prvním odemčení.
- Po dokončení připravte GPX a uložte jej přes systémové sdílení do Souborů. V RoadAtlasu zvolte výlet a **Cestovní nástroje → GPS záznamy (GPX)** nebo Offline deník → GPS stopa. Importovaný GPX zůstane lokálně ve webovém offline deníku až do synchronizace.
- Vynucené ukončení záznamníku, restart iPhonu, odebrání oprávnění nebo výpadek GPS může přerušit záznam. Po dalším otevření aplikace je možné pokračovat do nového segmentu. Nejde o garantovaný záznam po ukončení procesu.
- Záznamník neodesílá souřadnice na server přímo; přenos GPX je explicitní. Aplikace neshromažďuje data, když je záznam vypnutý. GPS může zvýšit spotřebu baterie.

## Ověření před reálným cestováním

Tento zdrojový projekt nebyl sestaven ani podepsán v Xcode v linuxovém prostředí. Nejedná se o hotovou nainstalovanou nebo publikovanou aplikaci z App Store.

Na fyzickém iPhonu otestujte alespoň: 1) běh 15–30 minut v jiné navigační aplikaci, 2) zamčený displej, 3) režim Letadlo s funkční GPS, 4) pozastavení/pokračování, 5) záznam s odebraným oprávněním, 6) vynucené ukončení a obnovu, 7) sdílení GPX a import do offline i online RoadAtlasu. Porovnejte GPS vzdálenost s tachometrem a ověřte, zda při ztrátě polohy vznikne mezera, nikoli fiktivní přímá trasa.

## Android a živé sdílení

Android má vlastní projekt v `../android/`. Obě nativní aplikace v této verzi pořizují offline GPS stopu a exportují GPX. Webová funkce Posádky naživo sdílí polohu pouze z otevřené webové stránky mezi členy oprávněného prostoru; přímé nativní přenosy na pozadí vyžadují bezpečné spárování zařízení a dostupné API. Nepřidávejte do klientů servisní token soukromého hostingu.
