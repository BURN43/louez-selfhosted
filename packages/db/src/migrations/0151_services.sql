CREATE TABLE `service_requests` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`number` varchar(20) NOT NULL,
	`submission_key` varchar(36) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'new',
	`done_at` timestamp,
	`services` json NOT NULL,
	`message` text NOT NULL,
	`urgency` varchar(20) NOT NULL,
	`wished_date` date,
	`name` varchar(200) NOT NULL,
	`phone` varchar(50),
	`email` varchar(255),
	`postal_code` varchar(20) NOT NULL,
	`city` varchar(100) NOT NULL,
	`street` varchar(200),
	`photos` json NOT NULL,
	`note` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `service_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `service_requests_store_number_unique` UNIQUE(`store_id`,`number`),
	CONSTRAINT `service_requests_store_submission_unique` UNIQUE(`store_id`,`submission_key`)
);
--> statement-breakpoint
CREATE TABLE `services` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`name` varchar(120) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`description` text,
	`points` json NOT NULL,
	`icon` varchar(40),
	`images` json NOT NULL,
	`is_active` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `services_id` PRIMARY KEY(`id`),
	CONSTRAINT `services_store_slug_unique` UNIQUE(`store_id`,`slug`)
);
--> statement-breakpoint
ALTER TABLE `service_requests` ADD CONSTRAINT `service_requests_store_id_stores_id_fk` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `services` ADD CONSTRAINT `services_store_id_stores_id_fk` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `service_requests_store_status_idx` ON `service_requests` (`store_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `service_requests_done_idx` ON `service_requests` (`done_at`);