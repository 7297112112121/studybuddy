CREATE TYPE "classroom_language" AS ENUM('python', 'javascript', 'java', 'cpp');--> statement-breakpoint
CREATE TABLE "classroom_draft" (
	"user_id" text PRIMARY KEY,
	"content" text,
	"language" "classroom_language" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
