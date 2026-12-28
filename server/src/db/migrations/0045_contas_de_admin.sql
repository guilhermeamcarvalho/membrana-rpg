ALTER TABLE `users` ADD `admin` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `bloqueado_em` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `ultimo_acesso_em` integer;