ALTER TABLE "practice_wrong_record" ADD COLUMN "key_points" jsonb;--> statement-breakpoint
ALTER TABLE "practice_wrong_record" ADD COLUMN "ai_result" text;--> statement-breakpoint
ALTER TABLE "practice_wrong_record" ADD COLUMN "missed_key_points" jsonb;