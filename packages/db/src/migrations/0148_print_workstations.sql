CREATE TABLE `print_jobs` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`workstation_id` varchar(21) NOT NULL,
	`printer` varchar(200) NOT NULL,
	`options` json NOT NULL,
	`title` varchar(100) NOT NULL,
	`pdf` mediumblob,
	`status` varchar(20) NOT NULL DEFAULT 'waiting',
	`error` varchar(300),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`taken_at` timestamp,
	CONSTRAINT `print_jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `print_routes` (
	`store_id` varchar(21) NOT NULL,
	`document_type` varchar(40) NOT NULL,
	`workstation_id` varchar(21) NOT NULL,
	`printer` varchar(200) NOT NULL,
	`options` json NOT NULL,
	CONSTRAINT `print_routes_store_id_document_type_pk` PRIMARY KEY(`store_id`,`document_type`)
);
--> statement-breakpoint
CREATE TABLE `print_workstations` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`name` varchar(100) NOT NULL,
	`code_hash` varchar(64),
	`code_expires_at` timestamp,
	`key_hash` varchar(64),
	`connected_at` timestamp,
	`last_seen_at` timestamp,
	`installed_printers` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `print_workstations_id` PRIMARY KEY(`id`),
	CONSTRAINT `print_workstations_code_hash_unique` UNIQUE(`code_hash`),
	CONSTRAINT `print_workstations_key_hash_unique` UNIQUE(`key_hash`)
);
--> statement-breakpoint
ALTER TABLE `print_jobs` ADD CONSTRAINT `print_jobs_store_id_stores_id_fk` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `print_jobs` ADD CONSTRAINT `print_jobs_workstation_id_print_workstations_id_fk` FOREIGN KEY (`workstation_id`) REFERENCES `print_workstations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `print_routes` ADD CONSTRAINT `print_routes_store_id_stores_id_fk` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `print_routes` ADD CONSTRAINT `print_routes_workstation_id_print_workstations_id_fk` FOREIGN KEY (`workstation_id`) REFERENCES `print_workstations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `print_workstations` ADD CONSTRAINT `print_workstations_store_id_stores_id_fk` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `print_jobs_next_idx` ON `print_jobs` (`workstation_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `print_jobs_store_created_idx` ON `print_jobs` (`store_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `print_workstations_store_idx` ON `print_workstations` (`store_id`);