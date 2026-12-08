PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`map_id` text NOT NULL,
	`character_id` text,
	`nome` text NOT NULL,
	`imagem` text,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`tamanho` real DEFAULT 1 NOT NULL,
	`oculto` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_tokens`("id", "map_id", "character_id", "nome", "imagem", "x", "y", "tamanho", "oculto") SELECT "id", "map_id", "character_id", "nome", "imagem", "x", "y", "tamanho", "oculto" FROM `tokens`;--> statement-breakpoint
DROP TABLE `tokens`;--> statement-breakpoint
ALTER TABLE `__new_tokens` RENAME TO `tokens`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `tokens_map` ON `tokens` (`map_id`);--> statement-breakpoint
ALTER TABLE `gm_items` ADD `estrutura` text;