CREATE TABLE "bank_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"question_type" text NOT NULL,
	"stem" text NOT NULL,
	"options" jsonb,
	"answer" text NOT NULL,
	"key_points" jsonb,
	"subject" text NOT NULL,
	"chapter" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bank_question_user_subject_chapter" ON "bank_question" ("user_id","subject","chapter");