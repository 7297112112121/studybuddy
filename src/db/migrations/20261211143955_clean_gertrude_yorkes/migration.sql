CREATE TABLE "dispatch_rule" (
	"id" text PRIMARY KEY,
	"agent_id" text NOT NULL,
	"schedule_mode" text NOT NULL,
	"once_at" timestamp with time zone,
	"time" text,
	"weekday" integer,
	"day_of_month" integer,
	"action_type" text NOT NULL,
	"content_text" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"creator" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_schedule_sync" (
	"rule_id" text NOT NULL,
	"user_id" text NOT NULL,
	"schedule_id" text NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "position_model_binding" DROP CONSTRAINT "position_model_binding_position_id_position_id_fkey";--> statement-breakpoint
DROP TABLE "position";--> statement-breakpoint
DROP TABLE "position_model_binding";--> statement-breakpoint
DROP TABLE "user_role";--> statement-breakpoint
DROP TABLE "butler_outreach";--> statement-breakpoint
CREATE INDEX "dispatch_rule_agent" ON "dispatch_rule" ("agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_schedule_sync_rule_user" ON "user_schedule_sync" ("rule_id","user_id");--> statement-breakpoint
CREATE INDEX "user_schedule_sync_user" ON "user_schedule_sync" ("user_id");