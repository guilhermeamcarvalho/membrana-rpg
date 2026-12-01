CREATE TABLE `gm_items` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`nome` text NOT NULL,
	`categoria` text DEFAULT '' NOT NULL,
	`espacos` integer DEFAULT 1 NOT NULL,
	`descricao` text DEFAULT '' NOT NULL,
	`dados` text DEFAULT '[]' NOT NULL,
	`criado_em` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gm_items_owner` ON `gm_items` (`owner_id`);