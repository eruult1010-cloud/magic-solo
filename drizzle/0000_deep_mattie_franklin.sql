CREATE TABLE `config` (
	`name` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`nonce` text NOT NULL,
	`created` integer NOT NULL,
	`data` text NOT NULL,
	`total` integer NOT NULL,
	`status` text NOT NULL,
	`payment` text NOT NULL,
	`version` integer NOT NULL,
	CONSTRAINT "order_current" CHECK("orders"."version" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `once_per_customer` ON `orders` (`owner`,`nonce`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`version` integer NOT NULL,
	`created` integer NOT NULL,
	CONSTRAINT "product_current" CHECK("products"."version" > 0)
);
