-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "city" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "Event_city_startsAt_idx" ON "Event"("city", "startsAt");

-- A game must end after it starts, and fees and coach rates can't be negative.
ALTER TABLE "Event" ADD CONSTRAINT "Event_time_range" CHECK ("endsAt" > "startsAt");
ALTER TABLE "Event" ADD CONSTRAINT "Event_fee_nonneg" CHECK ("feePaise" >= 0);
ALTER TABLE "Trainer" ADD CONSTRAINT "Trainer_rate_nonneg" CHECK ("hourlyRatePaise" >= 0);
