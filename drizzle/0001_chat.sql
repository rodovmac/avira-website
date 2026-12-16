CREATE TABLE `chat_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`listing_id` text NOT NULL,
	`artist_id` text NOT NULL,
	`mode` text NOT NULL,
	`title` text NOT NULL,
	`artist_name` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`listing_id`) REFERENCES `records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`role` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`thread_id`) REFERENCES `chat_threads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `chat_messages_thread_created` ON `chat_messages` (`thread_id`,`created`);--> statement-breakpoint
CREATE TABLE `chat_threads` (
	`id` text PRIMARY KEY NOT NULL,
	`invite_id` text NOT NULL,
	`buyer_id` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`invite_id`) REFERENCES `chat_invites`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_threads_invite_id_unique` ON `chat_threads` (`invite_id`);