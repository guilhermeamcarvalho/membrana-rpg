PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_maps` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`nome` text NOT NULL,
	`imagem` text NOT NULL,
	`largura` integer NOT NULL,
	`altura` integer NOT NULL,
	`grade` text NOT NULL,
	`breu` text DEFAULT '[]' NOT NULL,
	`nevoa_areas` text DEFAULT '[]' NOT NULL,
	`ativo` integer DEFAULT false NOT NULL,
	`parent_map_id` text,
	`tipo` text DEFAULT 'tatico' NOT NULL,
	`nevoa` integer,
	`ambiente` text,
	`criado_em` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "maps_tipo" CHECK("__new_maps"."tipo" in ('tatico', 'exploracao')),
	CONSTRAINT "maps_nevoa" CHECK("__new_maps"."nevoa" is null or ("__new_maps"."nevoa" between 0 and 100)),
	CONSTRAINT "maps_ambiente" CHECK("__new_maps"."ambiente" is null or "__new_maps"."ambiente" in ('amb:estatica', 'amb:drone', 'amb:chuva', 'amb:coracao'))
);
--> statement-breakpoint
INSERT INTO `__new_maps`("id", "campaign_id", "nome", "imagem", "largura", "altura", "grade", "breu", "nevoa_areas", "ativo", "parent_map_id", "tipo", "nevoa", "ambiente", "criado_em") SELECT "id", "campaign_id", "nome", "imagem", "largura", "altura", "grade", "breu", "nevoa_areas", "ativo", "parent_map_id", "tipo", "nevoa", NULL, "criado_em" FROM `maps`;--> statement-breakpoint
DROP TABLE `maps`;--> statement-breakpoint
ALTER TABLE `__new_maps` RENAME TO `maps`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `maps_campaign` ON `maps` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `maps_parent` ON `maps` (`parent_map_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `maps_um_ativo` ON `maps` (`campaign_id`) WHERE "maps"."ativo" = 1;