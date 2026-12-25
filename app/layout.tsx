import type { Metadata,Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"RoadAtlas — moje cesty", description:"Osobní plánovač výletů autem, itinerářů a cestovatelských zážitků",manifest:"/manifest.webmanifest",appleWebApp:{capable:true,statusBarStyle:"default",title:"RoadAtlas"},icons:{icon:"/icons/icon-192.png",apple:"/icons/apple-touch-icon.png"} };
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#142d34"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="cs"><head><link rel="stylesheet" href="/vendor/leaflet.css"/></head><body>{children}</body></html>}
