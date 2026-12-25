# RoadAtlas GPS – Android

Nativní zdrojový projekt pro Android. Záznam funguje na platformním GPS bez internetu a bez Google Play Services. V aktivní aplikaci uživatel spustí foreground service typu `location` s trvalým oznámením a tlačítkem Stop. Aplikace si vyžádá přesnou polohu a na Androidu 13+ povolení oznámení. Nevyžaduje oprávnění k neustálému sledování na pozadí ani internet.

## Sestavení

- Otevřít adresář `android/` v Android Studiu s JDK 17, Android SDK 35 a Gradle 8.9 (AGP 8.7.3). Projekt neobsahuje Gradle wrapper JAR; v Android Studiu vyberte lokální Gradle 8.9 nebo si vytvořte wrapper z důvěryhodné lokální instalace (`gradle wrapper --gradle-version 8.9`).
- Spustit `app` na skutečném zařízení Android 8+. Pro distribuci vytvořit podepsaný build, nezveřejňovat podpisové klíče.
- Zahájit záznam z viditelné aplikace, potvrdit přesnou polohu a oznámení, přepnout do navigace, zamknout displej. Zkontrolovat průběžný růst záznamu. Po skončení použít tlačítko Ukončit a export GPX přes systémové Souborové rozhraní.
- Ověřit přepnutí do navigace, zamčení, airplane mode s aktivní GPS, omezení baterie výrobce, výpadek GPS, ukončení z oznámení, restart a GPX import do webu. Vynucené ukončení, restart zařízení nebo agresivní správa baterie mohou záznam přerušit; nikdy se tajně nezapíná po restartu.

GPS body se průběžně ukládají do soukromého souboru aplikace a po každém zápisu se synchronizují na úložiště. GPX se při exportu rozdělí do segmentů při výpadku signálu. Místní data zůstanou v telefonu; odinstalace je odstraní. V této verzi je GPX import ruční. Nativní živé přenosy vyžadují bezpečný mechanismus spárování zařízení a dostupné API s oprávněním ke konkrétnímu výletu; žádné administrátorské tokeny nesmí být v aplikaci.

Tento zdrojový projekt dosud nebyl sestaven do APK ani otestován na skutečném telefonu. Čistě javové souborové funkce je možné testovat nezávisle na Android SDK.
