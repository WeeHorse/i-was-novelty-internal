import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';
export const stars = sqliteTable('stars', {
  track: text('track').notNull(),
  member: text('member').notNull(),
  name: text('name').notNull(),
  created: integer('created').notNull(),
}, t => [primaryKey({ columns: [t.track,t.member] })]);
export const comments = sqliteTable('comments', {
  id: text('id').primaryKey(),
  track: text('track').notNull(),
  member: text('member').notNull(),
  name: text('name').notNull(),
  body: text('body').notNull(),
  created: integer('created').notNull(),
});
export const placements = sqliteTable('placements', {
  track: text('track').primaryKey(),
  panel: text('panel').notNull(),
});
export const shortlist = sqliteTable('shortlist', {
  id: text('id').primaryKey(),
  tracks: text('tracks').notNull(),
});
export const boardLayout = sqliteTable('board_layout', {
  id: text('id').primaryKey(),
  layout: text('layout').notNull(),
  revision: integer('revision').notNull(),
});
export const videos = sqliteTable('videos', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull(),
  url: text('url').notNull(),
  title: text('title').notNull(),
  created: integer('created').notNull(),
});

export const audioTracks = sqliteTable('audio_tracks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  bytes: integer('bytes').notNull(),
  section: text('section').notNull(),
  created: integer('created').notNull(),
});
