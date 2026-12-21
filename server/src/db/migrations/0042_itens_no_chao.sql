CREATE TABLE `map_dropped_items` (
	`id` text PRIMARY KEY NOT NULL,
	`map_id` text NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`item` text NOT NULL,
	`largado_por_nome` text,
	`em` text NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `maps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `map_dropped_items_map` ON `map_dropped_items` (`map_id`);