export const LANGS=["cs","en","de"] as const;
export type Language=typeof LANGS[number];
export type T=(cs:string,en:string,de:string)=>string;
export const translator=(lang:Language):T=>(cs,en,de)=>lang==="en"?en:lang==="de"?de:cs;
export const navLabels:Record<string,[string,string,string]>={
 road:["Na cestě","On the road","Unterwegs"],trips:["Moje výlety","My trips","Meine Reisen"],advisor:["Chytré plánování","Smart planning","Reiseassistent"],atlas:["Navštívené země","Visited countries","Besuchte Länder"],photos:["Fotky a videa","Photos & videos","Fotos & Videos"],stays:["Ubytování","Accommodation","Unterkünfte"],ideas:["Inspirace a nápady","Ideas and inspiration","Ideen und Inspiration"],budget:["Rozpočet cest","Travel budget","Reisebudget"],tools:["Cestovní nástroje","Travel tools","Reisewerkzeuge"],garage:["Moje garáž","My garage","Meine Garage"],planning:["Příprava a pravidla","Preparation & rules","Vorbereitung & Regeln"],documents:["Dokumenty","Documents","Dokumente"],contacts:["Cestující a kontakty","Travellers & contacts","Reisende & Kontakte"],stats:["Statistiky","Statistics","Statistik"],workspaces:["Uživatelé a sdílení","Users & sharing","Benutzer & Freigaben"],settings:["Nastavení a zálohy","Settings & backups","Einstellungen & Sicherungen"]
};
export function navLabel(id:string,lang:Language,fallback=""){const v=navLabels[id];return v?translator(lang)(...v):fallback}
export const variantLabels:Record<string,[string,string,string]>={
 current:["Stávající nastavení","Current settings","Aktuelle Einstellungen"],fast:["Preferovat dálnice","Prefer motorways","Autobahnen bevorzugen"],"avoid-tolls":["Bez placených úseků","Avoid toll roads","Mautstraßen vermeiden"],"avoid-highways":["Bez dálnic","Avoid motorways","Autobahnen vermeiden"],"avoid-highways-tolls":["Bez dálnic i mýta","Avoid motorways and tolls","Autobahnen und Maut vermeiden"],"avoid-ferries":["Bez automatických trajektů","Avoid automatic ferries","Automatische Fähren vermeiden"]
};
export function variantLabel(id:string,lang:Language){return variantLabels[id]?translator(lang)(...variantLabels[id]):id}
export const poiLabels:Record<string,[string,string,string]>={
 culture:["Památky a hrady","Historic sites & castles","Sehenswürdigkeiten & Burgen"],museum:["Muzea a galerie","Museums & galleries","Museen & Galerien"],nature:["Příroda a vyhlídky","Nature & viewpoints","Natur & Aussichtspunkte"],leisure:["Atrakce a zábava","Attractions & leisure","Attraktionen & Freizeit"]
};
export function poiLabel(id:string,lang:Language){return poiLabels[id]?translator(lang)(...poiLabels[id]):id}
export const locale=(lang:Language)=>({cs:"cs-CZ",en:"en-GB",de:"de-DE"}[lang]);
export const numberLabel=(n:number,lang:Language,digits=0)=>new Intl.NumberFormat(locale(lang),{maximumFractionDigits:digits}).format(n);
export const moneyLabel=(n:number,lang:Language)=>new Intl.NumberFormat(locale(lang),{style:"currency",currency:"CZK",maximumFractionDigits:0}).format(n);
const kindLabels:Record<string,[string,string,string]>={Start:["Start","Start","Start"],Zastávka:["Zastávka","Stop","Stopp"],Průjezd:["Průjezd","Via point","Wegpunkt"],Památka:["Památka","Sight","Sehenswürdigkeit"],Ubytování:["Ubytování","Accommodation","Unterkunft"],Jídlo:["Jídlo","Food","Essen"],Příroda:["Příroda","Nature","Natur"],Cíl:["Cíl","Destination","Ziel"]};
export function kindLabel(k:string,l:Language){return kindLabels[k]?translator(l)(...kindLabels[k]):k}
export function tripStatusLabel(k:string,l:Language){return k==="planned"?translator(l)("Naplánováno","Planned","Geplant"):k==="done"?translator(l)("Navštíveno","Visited","Besucht"):translator(l)("Nápad","Idea","Idee")}
export function weatherLabel(code:number,lang:Language){const t=translator(lang);return code===0?t("Jasno","Clear","Klar"):code<=3?t("Oblačno","Cloudy","Bewölkt"):code<=48?t("Mlha","Fog","Nebel"):code>=95?t("Bouřky","Thunderstorms","Gewitter"):code>=71&&code<=77||code>=85?t("Sněžení","Snow","Schnee"):t("Srážky","Precipitation","Niederschlag")}
