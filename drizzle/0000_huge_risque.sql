CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`track` text NOT NULL,
	`member` text NOT NULL,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `placements` (
	`track` text PRIMARY KEY NOT NULL,
	`panel` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stars` (
	`track` text NOT NULL,
	`member` text NOT NULL,
	`name` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`track`, `member`)
);
