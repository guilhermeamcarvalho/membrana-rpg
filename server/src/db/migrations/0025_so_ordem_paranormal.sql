PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_game_systems` (
	`id` text PRIMARY KEY NOT NULL,
	`nome` text NOT NULL,
	`tipo` text NOT NULL,
	`config` text NOT NULL,
	CONSTRAINT "game_systems_tipo" CHECK("__new_game_systems"."tipo" in ('op2'))
);
--> statement-breakpoint
INSERT INTO `__new_game_systems`("id", "nome", "tipo", "config") SELECT "id", "nome", "tipo", "config" FROM `game_systems`;--> statement-breakpoint
DROP TABLE `game_systems`;--> statement-breakpoint
ALTER TABLE `__new_game_systems` RENAME TO `game_systems`;--> statement-breakpoint
PRAGMA foreign_keys=ON;