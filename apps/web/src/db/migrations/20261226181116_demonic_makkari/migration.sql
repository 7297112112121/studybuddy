CREATE TABLE "chat_context_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"agent_id" text NOT NULL,
	"session_id" text NOT NULL,
	"user_id" text NOT NULL,
	"used_tokens" integer DEFAULT 0 NOT NULL,
	"last_chat_input_tokens" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_context_usage_session_unique" UNIQUE("agent_id","session_id")
);
--> statement-breakpoint
CREATE INDEX "chat_context_usage_user_idx" ON "chat_context_usage" ("user_id");