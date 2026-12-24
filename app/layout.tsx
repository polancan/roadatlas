import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"RoadAtlas — moje cesty", description:"Osobní plánovač výletů autem, itinerářů a cestovatelských zážitků" };
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="cs"><head><link rel="stylesheet" href="/vendor/leaflet.css"/></head><body>{children}</body></html>}
