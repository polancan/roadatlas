import { sqliteTable, text, integer, primaryKey, index } from "drizzle-orm/sqlite-core";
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
 id:text("id").primaryKey(),workspaceId:text("workspace_id").notNull(),email:text("email").notNull(),role:text("role").notNull(),createdAt:integer("created_at").notNull(),userId:text("user_id")
},t=>[index("road_atlas_members_user").on(t.userId),index("road_atlas_members_email").on(t.email)]);
// Temporary, consent-based location sessions. Separate from trip state and itinerary edits.
export const liveSessions=sqliteTable("road_atlas_live_sessions",{
 id:text("id").primaryKey(),scope:text("scope").notNull(),tripId:text("trip_id").notNull(),ownerId:text("owner_id").notNull(),label:text("label").notNull(),vehicleId:text("vehicle_id").notNull().default(""),createdAt:integer("created_at").notNull(),expiresAt:integer("expires_at").notNull(),updatedAt:integer("updated_at").notNull(),points:text("points").notNull().default("[]"),revision:integer("revision").notNull().default(0)
});

// One independently versioned record per technical profile, trip preference
// or manually sourced rule. Composite key isolates every workspace.
export const planningRecords=sqliteTable("road_atlas_planning_records",{
 scope:text("scope").notNull(),kind:text("kind").notNull(),id:text("id").notNull(),
 payload:text("payload").notNull(),revision:integer("revision").notNull(),updatedAt:integer("updated_at").notNull()
},t=>[primaryKey({columns:[t.scope,t.kind,t.id]}),index("road_atlas_planning_scope_kind").on(t.scope,t.kind)]);
// Private document vault. Binaries live separately in the existing R2 binding.
export const documents=sqliteTable("road_atlas_documents",{
 id:text("id").primaryKey(),scope:text("scope").notNull(),tripId:text("trip_id").notNull().default(""),
 title:text("title").notNull(),fileName:text("file_name").notNull(),mime:text("mime").notNull(),
 bytes:integer("bytes").notNull(),category:text("category").notNull(),validUntil:text("valid_until").notNull().default(""),
 note:text("note").notNull().default(""),createdAt:integer("created_at").notNull(),trashedAt:integer("trashed_at")
},t=>[index("road_atlas_documents_scope_trip").on(t.scope,t.tripId)]);

// V16: private application registration and optional per-workspace consent directory.
export const accountProfiles=sqliteTable("road_atlas_account_profiles",{
 userId:text("user_id").primaryKey(),name:text("name").notNull(),phone:text("phone").notNull().default(""),address:text("address").notNull().default(""),contactEmail:text("contact_email").notNull().default(""),emergencyName:text("emergency_name").notNull().default(""),emergencyPhone:text("emergency_phone").notNull().default(""),shareContact:integer("share_contact").notNull().default(0),revision:integer("revision").notNull(),updatedAt:integer("updated_at").notNull()
});
// Local-only authentication. Hosted Sites never invoke the local authenticator.
export const localAccounts=sqliteTable("road_atlas_local_accounts",{
 id:text("id").primaryKey(),email:text("email").notNull().unique(),salt:text("salt").notNull(),passwordHash:text("password_hash").notNull(),role:text("role").notNull(),disabled:integer("disabled").notNull().default(0),createdAt:integer("created_at").notNull()
});
export const localSessions=sqliteTable("road_atlas_local_sessions",{
 tokenHash:text("token_hash").primaryKey(),userId:text("user_id").notNull(),expiresAt:integer("expires_at").notNull()
},t=>[index("road_atlas_local_sessions_user").on(t.userId)]);
export const localInvitations=sqliteTable("road_atlas_local_invitations",{
 tokenHash:text("token_hash").primaryKey(),email:text("email").notNull().unique(),expiresAt:integer("expires_at").notNull(),createdAt:integer("created_at").notNull()
});
export const localAuthAttempts=sqliteTable("road_atlas_local_auth_attempts",{
 key:text("key").primaryKey(),count:integer("count").notNull(),until:integer("until").notNull()
});
