-- AlterTable
ALTER TABLE `ApiToken` ADD COLUMN `scope` VARCHAR(10) NOT NULL DEFAULT 'upload';
