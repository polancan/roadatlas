import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const travelState=sqliteTable("travel_state",{
  id:text("id").primaryKey(),
  data:text("data").notNull(),
  updated:integer("updated").notNull(),
});
export const travelPhotos=sqliteTable("travel_photos",{
  id:text("id").primaryKey(),
  scope:text("scope").notNull().default("personal"),
  tripId:text("trip_id").notNull(),
  name:text("name").notNull(),
  mime:text("mime").notNull(),
  bytes:integer("bytes").notNull(),
  capturedAt:text("captured_at").notNull().default(""),
  lat:text("lat"),
  lng:text("lng"),
  caption:text("caption").notNull().default(""),
  place:text("place").notNull().default(""),
  createdAt:integer("created_at").notNull(),
});
export const workspaces=sqliteTable("road_atlas_workspaces",{
 id:text("id").primaryKey(),name:text("name").notNull(),ownerId:text("owner_id").notNull(),createdAt:integer("created_at").notNull()
});
export const workspaceMembers=sqliteTable("road_atlas_members",{
 id:text("id").primaryKey(),workspaceId:text("workspace_id").notNull(),email:text("email").notNull(),role:text("role").notNull(),createdAt:integer("created_at").notNull()
});
// Temporary, consent-based location sessions. Separate from trip state and itinerary edits.
export const liveSessions=sqliteTable("road_atlas_live_sessions",{
 id:text("id").primaryKey(),scope:text("scope").notNull(),tripId:text("trip_id").notNull(),ownerId:text("owner_id").notNull(),label:text("label").notNull(),vehicleId:text("vehicle_id").notNull().default(""),createdAt:integer("created_at").notNull(),expiresAt:integer("expires_at").notNull(),updatedAt:integer("updated_at").notNull(),points:text("points").notNull().default("[]"),revision:integer("revision").notNull().default(0)
});
