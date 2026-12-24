CREATE TABLE "butler_outreach" (
	"user_id" text PRIMARY KEY,
	"last_delivered_at" timestamp with time zone,
	"last_read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
