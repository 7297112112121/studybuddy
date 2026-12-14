CREATE TYPE "classroom_run_status" AS ENUM('completed', 'timeout', 'failed');--> statement-breakpoint
CREATE TABLE "classroom_run_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"code_id" uuid NOT NULL,
	"language" "classroom_language" NOT NULL,
	"status" "classroom_run_status" NOT NULL,
	"stdout" text,
	"stderr" text,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "classroom_run_record_code_created_idx" ON "classroom_run_record" ("code_id","created_at");--> statement-breakpoint
ALTER TABLE "classroom_run_record" ADD CONSTRAINT "classroom_run_record_code_id_classroom_code_id_fkey" FOREIGN KEY ("code_id") REFERENCES "classroom_code"("id") ON DELETE RESTRICT;