import {sqliteTable,text,integer,index} from 'drizzle-orm/sqlite-core'
export const records=sqliteTable("records",{id:text().primaryKey(),owner:text().notNull(),kind:text().notNull(),payload:text().notNull(),created:integer().notNull()})

export const chatInvites = sqliteTable('chat_invites', {
  id: text().primaryKey(),
  listingId: text('listing_id').notNull().references(() => records.id),
  artistId: text('artist_id').notNull(),
  mode: text().notNull(),
  title: text().notNull(),
  artistName: text('artist_name').notNull(),
  created: integer().notNull(),
})

export const chatThreads = sqliteTable('chat_threads', {
  id: text().primaryKey(),
  inviteId: text('invite_id').notNull().unique().references(() => chatInvites.id),
  buyerId: text('buyer_id').notNull(),
  created: integer().notNull(),
})

export const chatMessages = sqliteTable('chat_messages', {
  id: text().primaryKey(),
  threadId: text('thread_id').notNull().references(() => chatThreads.id),
  role: text().notNull(),
  body: text().notNull(),
  created: integer().notNull(),
}, table => [index('chat_messages_thread_created').on(table.threadId, table.created)])
