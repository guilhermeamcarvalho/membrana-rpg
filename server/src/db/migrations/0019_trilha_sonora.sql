CREATE TABLE `tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`nome` text NOT NULL,
	`arquivo` text NOT NULL,
	`criado_em` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tracks_campaign` ON `tracks` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `tracks_arquivo` ON `tracks` (`arquivo`);