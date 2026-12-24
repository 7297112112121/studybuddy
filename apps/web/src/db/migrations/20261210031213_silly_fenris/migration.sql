CREATE TABLE "agent_guidance_config" (
	"agent_id" text PRIMARY KEY,
	"proactive_onboarding" boolean DEFAULT false NOT NULL,
	"opening_prompt" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "position_model_binding" (
	"position_id" uuid PRIMARY KEY,
	"model_config_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_role" (
	"agent_id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"position_id" uuid NOT NULL,
	"name" text NOT NULL,
	"prompt" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "position_model_binding_model_config" ON "position_model_binding" ("model_config_id");--> statement-breakpoint
CREATE INDEX "user_role_user" ON "user_role" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_role_user_position" ON "user_role" ("user_id","position_id");--> statement-breakpoint
ALTER TABLE "position_model_binding" ADD CONSTRAINT "position_model_binding_position_id_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "position"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "position_model_binding" ADD CONSTRAINT "position_model_binding_model_config_id_model_config_id_fkey" FOREIGN KEY ("model_config_id") REFERENCES "model_config"("id") ON DELETE RESTRICT;
--> statement-breakpoint
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "owner_id")
VALUES ('internal', 'position_list', '职位清单读取', '读取管理员配置的职位清单,供介绍与引导创建(系统内部工具,随发版种子,存量行为不变)', true, 'system')