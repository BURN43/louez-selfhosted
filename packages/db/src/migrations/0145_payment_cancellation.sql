-- A store never holds two reservations with the same number. Until now a
-- race between two bookings could write one: the number was read, then
-- inserted, with nothing in between to hold it.
--
-- In each group of reservations of one store that share a number, one keeps
-- it: first one that has a document (a contract, an invoice), which the
-- customer may hold with that number, then the oldest. Every other one takes the number with
-- its rank, `2026-0004-2`, or with its own id where that one is taken or the number
-- is too long for it. Its history line names both numbers, and the new one
-- is read back from that line: both statements run in one transaction on the
-- runner's one connection. Once done, no number is shared: a second run
-- changes nothing. `updated_at` is left as it is.
--
-- The index comes before the new columns: a booking that takes a number twice while
-- this runs fails it, with nothing else changed, and it can run again.
START TRANSACTION;--> statement-breakpoint
INSERT INTO `reservation_activity` (
	`id`,
	`reservation_id`,
	`user_id`,
	`activity_type`,
	`description`,
	`metadata`,
	`created_at`
)
SELECT
	LEFT(REPLACE(UUID(), '-', ''), 21),
	`renamed`.`id`,
	NULL,
	'modified',
	CONCAT(`renamed`.`number`, ' → ', `renamed`.`new_number`),
	JSON_OBJECT(
		'kind', 'number_made_unique',
		'migration', 'reservations_store_number_unique',
		'previousNumber', `renamed`.`number`,
		'number', `renamed`.`new_number`
	),
	NOW()
FROM (
	SELECT
		`ranked`.`id`,
		`ranked`.`number`,
		CASE
			WHEN CHAR_LENGTH(`ranked`.`number`) > 40 OR EXISTS (
				SELECT 1 FROM `reservations` AS `taken`
				WHERE `taken`.`store_id` = `ranked`.`store_id`
					AND `taken`.`number` = CONCAT(`ranked`.`number`, '-', `ranked`.`place`)
			)
			THEN CONCAT(LEFT(`ranked`.`number`, 28), '-', `ranked`.`id`)
			ELSE CONCAT(`ranked`.`number`, '-', `ranked`.`place`)
		END AS `new_number`
	FROM (
		SELECT
			`r`.`id`,
			`r`.`store_id`,
			`r`.`number`,
			ROW_NUMBER() OVER (
				PARTITION BY `r`.`store_id`, `r`.`number`
				ORDER BY
					EXISTS (SELECT 1 FROM `documents` WHERE `documents`.`reservation_id` = `r`.`id`) DESC,
					`r`.`created_at`,
					`r`.`id`
			) AS `place`
		FROM `reservations` AS `r`
	) AS `ranked`
	WHERE `ranked`.`place` > 1
) AS `renamed`;--> statement-breakpoint
UPDATE `reservations`
INNER JOIN `reservation_activity`
	ON `reservation_activity`.`reservation_id` = `reservations`.`id`
	AND `reservation_activity`.`activity_type` = 'modified'
	AND JSON_UNQUOTE(JSON_EXTRACT(`reservation_activity`.`metadata`, '$.kind')) = 'number_made_unique'
SET `reservations`.`number` = JSON_UNQUOTE(JSON_EXTRACT(`reservation_activity`.`metadata`, '$.number'));--> statement-breakpoint
COMMIT;--> statement-breakpoint
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_store_number_unique` UNIQUE(`store_id`,`number`);--> statement-breakpoint
ALTER TABLE `payments` ADD `cancelled_at` timestamp;--> statement-breakpoint
ALTER TABLE `payments` ADD `cancelled_by` varchar(21);--> statement-breakpoint
ALTER TABLE `payments` ADD `cancellation_reason` varchar(500);
