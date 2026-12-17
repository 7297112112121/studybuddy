CREATE TABLE "practice_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"subject" text NOT NULL,
	"chapter" text NOT NULL,
	"status" text NOT NULL,
	"answered" jsonb NOT NULL,
	"skipped" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_progress_scope_unique" UNIQUE("user_id","subject","chapter")
);
--> statement-breakpoint
CREATE TABLE "practice_wrong_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"question_id" uuid NOT NULL,
	"question_type" text NOT NULL,
	"stem" text NOT NULL,
	"options" jsonb,
	"answer" text NOT NULL,
	"user_answer" text NOT NULL,
	"subject" text NOT NULL,
	"chapter" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "practice_wrong_record_user_subject_chapter" ON "practice_wrong_record" ("user_id","subject","chapter");