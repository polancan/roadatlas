import {env} from "cloudflare:workers";
import {getDb} from "@/db";
import {documents} from "@/db/schema";
import {and,desc,eq} from "drizzle-orm";
import type {TravelDocument} from "./model";
export const publicDocument=(row:typeof documents.$inferSelect):TravelDocument=>{
 const {scope,...doc}=row;return doc as TravelDocument;
};
export async function listDocuments(scope:string){return (await getDb().select().from(documents).where(eq(documents.scope,scope)).orderBy(desc(documents.createdAt)).limit(151)).map(publicDocument);}
export async function findDocument(scope:string,id:string){const [row]=await getDb().select().from(documents).where(and(eq(documents.scope,scope),eq(documents.id,id)));return row||null;}
export async function documentKey(scope:string,id:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(scope));
 return "vault/"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")+"/"+id;
}
