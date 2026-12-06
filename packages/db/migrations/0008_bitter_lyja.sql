CREATE TYPE "public"."space_member_role" AS ENUM('owner', 'moderator', 'member');--> statement-breakpoint
CREATE TYPE "public"."space_visibility" AS ENUM('public', 'password');--> statement-breakpoint
CREATE TABLE "space_members" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"spaceId" bigint NOT NULL,
	"userId" bigint NOT NULL,
	"role" "space_member_role" DEFAULT 'member' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spaces" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"visibility" "space_visibility" DEFAULT 'public' NOT NULL,
	"accessPasswordHash" varchar(255),
	"ownerId" bigint,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "spaces_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
-- 默认空间「广场」：存量 topics.spaceId DEFAULT 1 的引用目标（须先于 FK 校验）
INSERT INTO "spaces" ("id", "slug", "name", "visibility") VALUES (1, 'agora', '广场', 'public');--> statement-breakpoint
SELECT setval('"spaces_id_seq"', 1);--> statement-breakpoint
ALTER TABLE "admin_audit_logs" ADD COLUMN "spaceId" bigint;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "spaceId" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "space_members" ADD CONSTRAINT "space_members_spaceId_spaces_id_fk" FOREIGN KEY ("spaceId") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_members" ADD CONSTRAINT "space_members_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spaces" ADD CONSTRAINT "spaces_ownerId_users_id_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "space_members_space_user" ON "space_members" USING btree ("spaceId","userId");--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_spaceId_spaces_id_fk" FOREIGN KEY ("spaceId") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;