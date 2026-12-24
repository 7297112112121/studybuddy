CREATE TABLE "agent_model_binding" (
	"agent_id" text PRIMARY KEY,
	"model_config_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL UNIQUE,
	"provider_type" text NOT NULL,
	"model" text NOT NULL,
	"credential_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"base_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "agent_model_binding_model_config" ON "agent_model_binding" ("model_config_id");--> statement-breakpoint
ALTER TABLE "agent_model_binding" ADD CONSTRAINT "agent_model_binding_model_config_id_model_config_id_fkey" FOREIGN KEY ("model_config_id") REFERENCES "model_config"("id") ON DELETE RESTRICT;