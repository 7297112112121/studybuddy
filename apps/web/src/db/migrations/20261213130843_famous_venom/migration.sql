CREATE TABLE "classroom_code" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"content" text,
	"language" "classroom_language" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_state" (
	"user_id" text PRIMARY KEY,
	"last_opened_code_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "classroom_code_user_name_unique" ON "classroom_code" ("user_id","name");--> statement-breakpoint
ALTER TABLE "classroom_state" ADD CONSTRAINT "classroom_state_last_opened_code_id_classroom_code_id_fkey" FOREIGN KEY ("last_opened_code_id") REFERENCES "classroom_code"("id") ON DELETE RESTRICT;