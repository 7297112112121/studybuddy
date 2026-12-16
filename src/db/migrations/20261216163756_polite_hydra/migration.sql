CREATE TABLE "site_background_config" (
	"id" integer PRIMARY KEY,
	"candidate" text NOT NULL,
	"animation_enabled" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
