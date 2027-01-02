CREATE TABLE `unit_check_reminders` (
	`id` varchar(21) NOT NULL,
	`product_unit_id` varchar(21) NOT NULL,
	`kind` varchar(20) NOT NULL,
	`until` date NOT NULL,
	`stage` varchar(20) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `unit_check_reminders_id` PRIMARY KEY(`id`),
	CONSTRAINT `unit_check_reminders_occurrence_unique` UNIQUE(`product_unit_id`,`kind`,`until`,`stage`)
);
--> statement-breakpoint
CREATE TABLE `unit_number_sequences` (
	`store_id` varchar(21) NOT NULL,
	`next_number` int NOT NULL,
	CONSTRAINT `unit_number_sequences_store_id` PRIMARY KEY(`store_id`)
);
--> statement-breakpoint
ALTER TABLE `product_units` ADD `store_id` varchar(21);--> statement-breakpoint
ALTER TABLE `product_units` ADD `asset_number` varchar(20);--> statement-breakpoint
ALTER TABLE `product_units` ADD `license_plate` varchar(20);--> statement-breakpoint
ALTER TABLE `product_units` ADD `vin` varchar(30);--> statement-breakpoint
ALTER TABLE `product_units` ADD `serial_number` varchar(100);--> statement-breakpoint
ALTER TABLE `product_units` ADD `hu_until` date;--> statement-breakpoint
ALTER TABLE `product_units` ADD `inspection_until` date;--> statement-breakpoint
ALTER TABLE `product_units` ADD `meter_reading` decimal(10,1);--> statement-breakpoint
ALTER TABLE `product_units` ADD `storage_location` varchar(100);--> statement-breakpoint
ALTER TABLE `products` ADD `asset_type` varchar(20);--> statement-breakpoint
ALTER TABLE `products` ADD `specs` json;--> statement-breakpoint
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_store_asset_number_unique` UNIQUE(`store_id`,`asset_number`);--> statement-breakpoint
ALTER TABLE `unit_check_reminders` ADD CONSTRAINT `unit_check_reminders_product_unit_id_product_units_id_fk` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The units there already are numbered too, in each store by age, and the store goes on after the last.
UPDATE `product_units` u
INNER JOIN (
	SELECT pu.`id`, p.`store_id`, ROW_NUMBER() OVER (PARTITION BY p.`store_id` ORDER BY pu.`created_at`, pu.`identifier`, pu.`id`) AS `number`
	FROM `product_units` pu
	INNER JOIN `products` p ON p.`id` = pu.`product_id`
) numbered ON numbered.`id` = u.`id`
SET u.`store_id` = numbered.`store_id`, u.`asset_number` = CONCAT('GER-', IF(numbered.`number` < 10000, LPAD(numbered.`number`, 4, '0'), numbered.`number`));--> statement-breakpoint
INSERT INTO `unit_number_sequences` (`store_id`, `next_number`)
SELECT `store_id`, COUNT(*) + 1 FROM `product_units` WHERE `store_id` IS NOT NULL GROUP BY `store_id`;
