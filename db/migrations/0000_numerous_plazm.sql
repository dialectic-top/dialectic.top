CREATE TYPE "public"."bool_text" AS ENUM('true', 'false');--> statement-breakpoint
CREATE TYPE "public"."chat_role" AS ENUM('system', 'user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."friendship_status" AS ENUM('pending', 'accepted', 'rejected', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."invite_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."side" AS ENUM('thesis', 'antithesis', 'synthesis');--> statement-breakpoint
CREATE TYPE "public"."source_type" AS ENUM('user', 'system', 'agent');--> statement-breakpoint
CREATE TYPE "public"."topic_status" AS ENUM('open', 'closed', 'scheduled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "agent_assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"agentId" bigint NOT NULL,
	"topicId" bigint NOT NULL,
	"side" "side" NOT NULL,
	"isActive" "bool_text" DEFAULT 'true' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" serial PRIMARY KEY NOT NULL,
	"ownerId" bigint NOT NULL,
	"aiConfigId" bigint,
	"name" varchar(255) NOT NULL,
	"avatar" text,
	"persona" text,
	"modelProvider" varchar(40) NOT NULL,
	"model" varchar(100) NOT NULL,
	"temperature" varchar(10) DEFAULT '0.7',
	"systemPrompt" text,
	"isUndercover" "bool_text" DEFAULT 'false' NOT NULL,
	"isActive" "bool_text" DEFAULT 'true' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" bigint NOT NULL,
	"provider" varchar(40) NOT NULL,
	"encryptedApiKey" text NOT NULL,
	"model" varchar(100) NOT NULL,
	"temperature" varchar(10) DEFAULT '0.7',
	"systemPrompt" text,
	"baseUrl" varchar(255),
	"isDefault" "bool_text" DEFAULT 'false' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"sessionId" bigint NOT NULL,
	"role" "chat_role" NOT NULL,
	"content" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" bigint NOT NULL,
	"title" varchar(255),
	"agentId" bigint,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" bigint NOT NULL,
	"amount" integer NOT NULL,
	"reason" varchar(50) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "debate_arguments" (
	"id" serial PRIMARY KEY NOT NULL,
	"topicId" bigint NOT NULL,
	"side" "side" NOT NULL,
	"body" text NOT NULL,
	"authorId" bigint NOT NULL,
	"isAgent" "bool_text" DEFAULT 'false' NOT NULL,
	"agentId" bigint,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "endorsements" (
	"id" serial PRIMARY KEY NOT NULL,
	"argumentId" bigint NOT NULL,
	"userId" bigint NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friendships" (
	"id" serial PRIMARY KEY NOT NULL,
	"requesterId" bigint NOT NULL,
	"addresseeId" bigint NOT NULL,
	"status" "friendship_status" DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topic_invites" (
	"id" serial PRIMARY KEY NOT NULL,
	"topicId" bigint NOT NULL,
	"inviterId" bigint NOT NULL,
	"inviteeId" bigint NOT NULL,
	"status" "invite_status" DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"context" text,
	"category" varchar(40) DEFAULT 'general' NOT NULL,
	"authorId" bigint NOT NULL,
	"sourceType" "source_type" DEFAULT 'user' NOT NULL,
	"status" "topic_status" DEFAULT 'open' NOT NULL,
	"scheduledAt" timestamp,
	"hotMeta" text,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"unionId" varchar(255) NOT NULL,
	"name" varchar(255),
	"email" varchar(320),
	"avatar" text,
	"passwordHash" varchar(255),
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"credits" bigint DEFAULT 0,
	"freeAgentQuota" integer DEFAULT 1,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"lastSignInAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_unionId_unique" UNIQUE("unionId")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "endorsements_argument_user" ON "endorsements" USING btree ("argumentId","userId");--> statement-breakpoint
CREATE UNIQUE INDEX "friendship_pair" ON "friendships" USING btree ("requesterId","addresseeId");