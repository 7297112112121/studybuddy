CREATE TABLE "observability_model_call" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"call_id" text NOT NULL CONSTRAINT "observability_model_call_call_id_unique" UNIQUE,
	"session_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"model" text NOT NULL,
	"status" text NOT NULL,
	"missing_parts" jsonb NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "observability_model_call_session_sequence_unique" UNIQUE("session_id","sequence")
);
--> statement-breakpoint
CREATE TABLE "observability_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"source" text NOT NULL,
	"session_key" text NOT NULL,
	"user_id" text NOT NULL,
	"agent_id" text,
	"first_call_at" timestamp with time zone NOT NULL,
	"last_call_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "observability_session_source_key_unique" UNIQUE("source","session_key")
);
--> statement-breakpoint
CREATE INDEX "observability_model_call_session_started_idx" ON "observability_model_call" ("session_id","started_at");--> statement-breakpoint
CREATE INDEX "observability_model_call_created_at_idx" ON "observability_model_call" ("created_at");--> statement-breakpoint
CREATE INDEX "observability_session_last_call_at_idx" ON "observability_session" ("last_call_at");--> statement-breakpoint
ALTER TABLE "observability_model_call" ADD CONSTRAINT "observability_model_call_tofmBjLenlr6_fkey" FOREIGN KEY ("session_id") REFERENCES "observability_session"("id") ON DELETE CASCADE;