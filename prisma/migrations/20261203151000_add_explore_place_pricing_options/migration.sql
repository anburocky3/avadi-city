-- AlterTable
ALTER TABLE `explore_places`
    ADD COLUMN `pricing_type` VARCHAR(191) NULL,
    ADD COLUMN `minimum_price` DOUBLE NULL,
    ADD COLUMN `maximum_price` DOUBLE NULL,
    ADD COLUMN `pricing_details` TEXT NULL,
    ADD COLUMN `pricing_contact` TEXT NULL;
