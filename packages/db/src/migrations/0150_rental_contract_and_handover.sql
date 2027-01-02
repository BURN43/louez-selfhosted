CREATE TABLE `contract_templates` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`content` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contract_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `item_defects` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`product_id` varchar(21) NOT NULL,
	`product_unit_id` varchar(21),
	`description` varchar(500) NOT NULL,
	`is_unsafe` boolean NOT NULL DEFAULT false,
	`photo` json,
	`inspection_id` varchar(21),
	`created_by_user_id` varchar(21),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`fixed_at` timestamp,
	CONSTRAINT `item_defects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reservation_incidents` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`reservation_id` varchar(21) NOT NULL,
	`reservation_item_id` varchar(21) NOT NULL,
	`product_id` varchar(21),
	`product_unit_id` varchar(21),
	`item_name` varchar(255) NOT NULL,
	`kind` enum('theft','loss','defect','accident') NOT NULL,
	`occurred_at` timestamp NOT NULL,
	`place` varchar(255),
	`description` text NOT NULL,
	`is_whole_item` boolean,
	`usability` enum('usable','limited','unusable'),
	`others_involved` text,
	`police_station` varchar(255),
	`police_reference` varchar(100),
	`photos` json NOT NULL,
	`rent_decision` enum('open','unchanged','reduced','ended') NOT NULL,
	`rent_reduction` decimal(10,2),
	`deposit_decision` enum('unchanged','held') NOT NULL,
	`block_kind` enum('unit','stock'),
	`downtime_id` varchar(21),
	`released_at` timestamp,
	`closed_at` timestamp,
	`created_by_user_id` varchar(21),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reservation_incidents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `inspection_items` ADD `is_clean` boolean;--> statement-breakpoint
ALTER TABLE `inspection_items` ADD `defects` json;--> statement-breakpoint
ALTER TABLE `inspection_template_fields` ADD `applies_to` enum('both','departure','return') DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE `inspections` ADD `deposit_deductions` json;--> statement-breakpoint
ALTER TABLE `inspections` ADD `staff_signature` longtext;--> statement-breakpoint
ALTER TABLE `inspections` ADD `staff_signer_name` varchar(255);--> statement-breakpoint
ALTER TABLE `inspections` ADD `staff_signed_at` timestamp;--> statement-breakpoint
ALTER TABLE `inspections` ADD `customer_objection` text;--> statement-breakpoint
ALTER TABLE `reservations` ADD `contract_template_id` varchar(21);--> statement-breakpoint
ALTER TABLE `store_legal_profiles` ADD `owner_name` varchar(255);--> statement-breakpoint
ALTER TABLE `store_legal_profiles` ADD `tax_number` varchar(64);--> statement-breakpoint
ALTER TABLE `store_legal_profiles` ADD `small_business` boolean;--> statement-breakpoint
ALTER TABLE `stores` ADD `contract_template_id` varchar(21);--> statement-breakpoint
CREATE INDEX `contract_templates_store_idx` ON `contract_templates` (`store_id`);--> statement-breakpoint
CREATE INDEX `item_defects_product_idx` ON `item_defects` (`store_id`,`product_id`);--> statement-breakpoint
CREATE INDEX `reservation_incidents_reservation_idx` ON `reservation_incidents` (`reservation_id`);--> statement-breakpoint
CREATE INDEX `reservation_incidents_store_idx` ON `reservation_incidents` (`store_id`);