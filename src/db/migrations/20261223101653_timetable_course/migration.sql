CREATE TABLE "timetable_course" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"content" text,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"start_week" integer NOT NULL,
	"end_week" integer NOT NULL,
	"week_parity" text DEFAULT 'all' NOT NULL,
	"first_week_monday" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "timetable_course_user" ON "timetable_course" ("user_id");