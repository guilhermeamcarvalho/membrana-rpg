CREATE TABLE `case_objectives` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`texto` text NOT NULL,
	`feito` integer DEFAULT false NOT NULL,
	`criado_em` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `case_objectives_campaign` ON `case_objectives` (`campaign_id`);--> statement-breakpoint
CREATE TABLE `clue_boards` (
	`campaign_id` text PRIMARY KEY NOT NULL,
	`quadro` text NOT NULL,
	`atualizado_em` integer NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `session_diary` (
	`campaign_id` text NOT NULL,
	`sessao` integer NOT NULL,
	`autor_id` text NOT NULL,
	`tipo` text NOT NULL,
	`texto` text DEFAULT '' NOT NULL,
	`publicado_em` integer,
	`atualizado_em` integer NOT NULL,
	PRIMARY KEY(`campaign_id`, `sessao`, `autor_id`, `tipo`),
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`autor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "session_diary_tipo" CHECK("session_diary"."tipo" in ('nota', 'resumo'))
);
