PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_clues` (
	`id` text PRIMARY KEY NOT NULL,
	`map_id` text,
	`campaign_id` text,
	`titulo` text NOT NULL,
	`texto` text DEFAULT '' NOT NULL,
	`imagem` text,
	`tamanho` real DEFAULT 1 NOT NULL,
	`nota_mestre` text DEFAULT '' NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`visivel` integer DEFAULT false NOT NULL,
	`manter_visivel` integer DEFAULT false NOT NULL,
	`descoberta` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_clues`("id", "map_id", "campaign_id", "titulo", "texto", "imagem", "tamanho", "nota_mestre", "x", "y", "visivel", "manter_visivel", "descoberta") SELECT "id", "map_id", (SELECT "campaign_id" FROM "maps" WHERE "maps"."id" = "clues"."map_id"), "titulo", "texto", "imagem", "tamanho", "nota_mestre", "x", "y", "visivel", "manter_visivel", "descoberta" FROM `clues`;--> statement-breakpoint
DROP TABLE `clues`;--> statement-breakpoint
ALTER TABLE `__new_clues` RENAME TO `clues`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `clues_map` ON `clues` (`map_id`);--> statement-breakpoint
CREATE INDEX `clues_campaign` ON `clues` (`campaign_id`);