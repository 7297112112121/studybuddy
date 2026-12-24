CREATE TYPE "numbering_type_status" AS ENUM('active', 'deleted');--> statement-breakpoint
CREATE TABLE "issued_number" (
	"id" text PRIMARY KEY,
	"type_id" text NOT NULL,
	"number" integer NOT NULL,
	"issued_by" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "numbering_type" (
	"id" text PRIMARY KEY,
	"type_key" text NOT NULL,
	"is_builtin" boolean DEFAULT false NOT NULL,
	"baseline_max" integer DEFAULT 0 NOT NULL,
	"status" "numbering_type_status" DEFAULT 'active'::"numbering_type_status" NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "issued_number_type_number" ON "issued_number" ("type_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "numbering_type_key" ON "numbering_type" ("type_key");--> statement-breakpoint
ALTER TABLE "issued_number" ADD CONSTRAINT "issued_number_type_id_numbering_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "numbering_type"("id");