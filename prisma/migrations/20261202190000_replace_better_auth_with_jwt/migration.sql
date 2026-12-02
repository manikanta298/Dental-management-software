-- Replace Better Auth staff sessions/accounts with stateless JWT sessions.
-- Existing bcrypt hashes remain on User.password and continue to work.
ALTER TABLE `User`
  ADD COLUMN `authVersion` INTEGER NOT NULL DEFAULT 0,
  DROP COLUMN `emailVerifiedBa`;

DROP TABLE IF EXISTS `BaSession`;
DROP TABLE IF EXISTS `BaAccount`;
DROP TABLE IF EXISTS `BaVerification`;
