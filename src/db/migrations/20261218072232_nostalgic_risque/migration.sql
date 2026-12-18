CREATE TABLE "preset_agent_registry" (
	"id" text PRIMARY KEY,
	"preset_id" text NOT NULL,
	"user_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "preset_agent_registry_preset_user_unique" ON "preset_agent_registry" ("preset_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "preset_agent_registry_agent_unique" ON "preset_agent_registry" ("agent_id");