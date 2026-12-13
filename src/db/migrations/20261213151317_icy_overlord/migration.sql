CREATE TABLE "plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendar_entry" ADD COLUMN "plan_id" uuid;--> statement-breakpoint
ALTER TABLE "calendar_entry" ADD COLUMN "order_value" integer;--> statement-breakpoint
CREATE INDEX "calendar_entry_user_plan" ON "calendar_entry" ("user_id","plan_id");--> statement-breakpoint
CREATE INDEX "plan_user" ON "plan" ("user_id");