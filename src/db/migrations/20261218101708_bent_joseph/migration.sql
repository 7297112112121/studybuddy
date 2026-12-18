CREATE TABLE "grading_binding" (
	"id" text PRIMARY KEY,
	"agent_id" text NOT NULL,
	"operated_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
