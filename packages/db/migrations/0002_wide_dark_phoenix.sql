CREATE TYPE "public"."moderation_target" AS ENUM('topic', 'argument', 'username', 'agent_argument');--> statement-breakpoint
CREATE TYPE "public"."moderation_verdict" AS ENUM('pass', 'block');--> statement-breakpoint
CREATE TABLE "moderation_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"targetType" "moderation_target" NOT NULL,
	"targetId" bigint,
	"provider" varchar(40) NOT NULL,
	"verdict" "moderation_verdict" NOT NULL,
	"detail" text,
	"latencyMs" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
