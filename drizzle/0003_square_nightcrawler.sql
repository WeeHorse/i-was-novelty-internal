CREATE TABLE `videos` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`created` integer NOT NULL
);
