CREATE TABLE `instance_smtp` (
	`id` varchar(21) NOT NULL,
	`host` varchar(255) NOT NULL,
	`port` int NOT NULL,
	`username` varchar(255) NOT NULL,
	`encrypted_password` text NOT NULL,
	`from_name` varchar(255) NOT NULL,
	`from_address` varchar(255) NOT NULL,
	`updated_by_user_id` varchar(21),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `instance_smtp_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `email_logs` ADD `sent_by_user_id` varchar(21);--> statement-breakpoint
ALTER TABLE `email_logs` ADD `documents` json;