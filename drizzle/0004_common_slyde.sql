CREATE TABLE `audio_tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`bytes` integer NOT NULL,
	`section` text NOT NULL,
	`created` integer NOT NULL
);
