-- id 列统一为 bigint（serial → bigint，序列默认值保留；外键引用列原本就是 bigint）
ALTER TABLE "agent_assignments" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "ai_configs" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "chat_messages" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "chat_sessions" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "credit_transactions" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "debate_arguments" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "endorsements" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "friendships" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "topic_invites" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "topics" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "id" SET DATA TYPE bigint;--> statement-breakpoint
-- bool_text 枚举 → 原生 boolean（先 DROP DEFAULT，USING 显式转换存量数据，再设新默认值）
ALTER TABLE "agent_assignments" ALTER COLUMN "isActive" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "agent_assignments" ALTER COLUMN "isActive" SET DATA TYPE boolean USING ("isActive" = 'true');--> statement-breakpoint
ALTER TABLE "agent_assignments" ALTER COLUMN "isActive" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isUndercover" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isUndercover" SET DATA TYPE boolean USING ("isUndercover" = 'true');--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isUndercover" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isActive" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isActive" SET DATA TYPE boolean USING ("isActive" = 'true');--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "isActive" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "ai_configs" ALTER COLUMN "isDefault" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ai_configs" ALTER COLUMN "isDefault" SET DATA TYPE boolean USING ("isDefault" = 'true');--> statement-breakpoint
ALTER TABLE "ai_configs" ALTER COLUMN "isDefault" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "debate_arguments" ALTER COLUMN "isAgent" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "debate_arguments" ALTER COLUMN "isAgent" SET DATA TYPE boolean USING ("isAgent" = 'true');--> statement-breakpoint
ALTER TABLE "debate_arguments" ALTER COLUMN "isAgent" SET DEFAULT false;--> statement-breakpoint
-- 外键约束
ALTER TABLE "agent_assignments" ADD CONSTRAINT "agent_assignments_agentId_agents_id_fk" FOREIGN KEY ("agentId") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_assignments" ADD CONSTRAINT "agent_assignments_topicId_topics_id_fk" FOREIGN KEY ("topicId") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_ownerId_users_id_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_aiConfigId_ai_configs_id_fk" FOREIGN KEY ("aiConfigId") REFERENCES "public"."ai_configs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_configs" ADD CONSTRAINT "ai_configs_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sessionId_chat_sessions_id_fk" FOREIGN KEY ("sessionId") REFERENCES "public"."chat_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_agentId_agents_id_fk" FOREIGN KEY ("agentId") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_arguments" ADD CONSTRAINT "debate_arguments_topicId_topics_id_fk" FOREIGN KEY ("topicId") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_arguments" ADD CONSTRAINT "debate_arguments_authorId_users_id_fk" FOREIGN KEY ("authorId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debate_arguments" ADD CONSTRAINT "debate_arguments_agentId_agents_id_fk" FOREIGN KEY ("agentId") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_argumentId_debate_arguments_id_fk" FOREIGN KEY ("argumentId") REFERENCES "public"."debate_arguments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requesterId_users_id_fk" FOREIGN KEY ("requesterId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_addresseeId_users_id_fk" FOREIGN KEY ("addresseeId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_invites" ADD CONSTRAINT "topic_invites_topicId_topics_id_fk" FOREIGN KEY ("topicId") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_invites" ADD CONSTRAINT "topic_invites_inviterId_users_id_fk" FOREIGN KEY ("inviterId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_invites" ADD CONSTRAINT "topic_invites_inviteeId_users_id_fk" FOREIGN KEY ("inviteeId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_authorId_users_id_fk" FOREIGN KEY ("authorId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DROP TYPE "public"."bool_text";
