CREATE TABLE "agent_tool_binding" (
	"agent_id" text,
	"tool_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_tool_binding_pkey" PRIMARY KEY("agent_id","tool_id")
);
--> statement-breakpoint
CREATE TABLE "tool" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"category" text NOT NULL,
	"key" text,
	"name" text NOT NULL UNIQUE,
	"description" text DEFAULT '' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"is_team_developed" boolean DEFAULT false NOT NULL,
	"connection_config" jsonb DEFAULT '{}' NOT NULL,
	"credential_id" text,
	"owner_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "agent_tool_binding_tool" ON "agent_tool_binding" ("tool_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tool_key_unique" ON "tool" ("key") WHERE "key" is not null;--> statement-breakpoint
CREATE INDEX "tool_category" ON "tool" ("category");--> statement-breakpoint
ALTER TABLE "agent_tool_binding" ADD CONSTRAINT "agent_tool_binding_tool_id_tool_id_fkey" FOREIGN KEY ("tool_id") REFERENCES "tool"("id") ON DELETE RESTRICT;--> statement-breakpoint
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "owner_id")
VALUES ('internal', 'calendar_query', '日历查询', '按周锚查询用户日历条目(系统内部工具,随发版种子,存量行为不变)', true, 'system')
