-- CreateTable
CREATE TABLE `User` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `sessionVersion` INTEGER NOT NULL DEFAULT 0,
    `capacity` BIGINT NOT NULL DEFAULT 10737418240,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `File` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `storeName` VARCHAR(64) NOT NULL,
    `size` BIGINT NOT NULL,
    `mime` VARCHAR(255) NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `text` TEXT NULL,
    `device` VARCHAR(16) NOT NULL DEFAULT 'desktop',
    `deletedAt` DATETIME(3) NULL,
    `shareToken` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `File_storeName_key`(`storeName`),
    UNIQUE INDEX `File_shareToken_key`(`shareToken`),
    INDEX `File_userId_deletedAt_id_idx`(`userId`, `deletedAt`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `File` ADD CONSTRAINT `File_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
