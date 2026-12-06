ALTER TABLE "users" ADD COLUMN "isMuted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "isBanned" boolean DEFAULT false NOT NULL;