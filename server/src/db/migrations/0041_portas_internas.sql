CREATE TABLE `map_doors` (
	`id` text PRIMARY KEY NOT NULL,
	`map_id` text NOT NULL,
	`rotulo` text NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`aberta` integer DEFAULT false NOT NULL,
	`oculto` integer DEFAULT false NOT NULL,
	`acesso` text DEFAULT 'livre' NOT NULL,
	`sala_id` text,
	`breu_ids` text DEFAULT '[]' NOT NULL,
	`tranca` text,
	`estado_tranca` text,
	FOREIGN KEY (`map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sala_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "map_doors_acesso" CHECK("map_doors"."acesso" in ('mestre', 'livre'))
);
--> statement-breakpoint
CREATE INDEX `map_doors_map` ON `map_doors` (`map_id`);