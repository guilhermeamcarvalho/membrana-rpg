CREATE TABLE `email_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`expira_em` integer NOT NULL,
	`criado_em` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `email_tokens_user` ON `email_tokens` (`user_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `email_confirmado_em` integer;--> statement-breakpoint
-- Dados antigos: o e-mail de uma conta com Discord ligado veio do próprio Discord, que só passava o
-- e-mail confirmado (contaDoDiscord). Esse fica como confirmado; o do cadastro por e-mail, não.
UPDATE `users`
SET `email_confirmado_em` = (unixepoch('subsec') * 1000)
WHERE `email` IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM `identities`
    WHERE `identities`.`user_id` = `users`.`id` AND `identities`.`provedor` = 'discord'
  );
