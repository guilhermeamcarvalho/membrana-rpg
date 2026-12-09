CREATE TABLE `map_portals` (
	`id` text PRIMARY KEY NOT NULL,
	`map_id` text NOT NULL,
	`destino_map_id` text NOT NULL,
	`rotulo` text NOT NULL,
	`icone` text DEFAULT 'porta' NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`destino_x` real,
	`destino_y` real,
	`trazer_grupo` integer DEFAULT true NOT NULL,
	`oculto` integer DEFAULT false NOT NULL,
	`acesso` text DEFAULT 'mestre' NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`destino_map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "map_portals_icone" CHECK("map_portals"."icone" in ('porta', 'escada', 'elevador', 'entrada', 'saida', 'passagem')),
	CONSTRAINT "map_portals_acesso" CHECK("map_portals"."acesso" in ('mestre', 'pedir', 'livre'))
);
--> statement-breakpoint
CREATE INDEX `map_portals_map` ON `map_portals` (`map_id`);--> statement-breakpoint
CREATE INDEX `map_portals_destino` ON `map_portals` (`destino_map_id`);