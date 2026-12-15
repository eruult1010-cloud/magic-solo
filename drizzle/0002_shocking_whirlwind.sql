CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`target` text NOT NULL,
	`actor` text NOT NULL,
	`kind` text NOT NULL,
	`created` integer NOT NULL,
	`detail` text NOT NULL,
	`transaction_ref` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_bank_reference` ON `events` (`transaction_ref`);