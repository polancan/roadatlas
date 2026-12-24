import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const travelState=sqliteTable("travel_state",{
  id:text("id").primaryKey(),
  data:text("data").notNull(),
  updated:integer("updated").notNull(),
});
export const travelPhotos=sqliteTable("travel_photos",{
  id:text("id").primaryKey(),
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
