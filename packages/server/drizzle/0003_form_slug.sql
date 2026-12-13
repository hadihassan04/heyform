ALTER TABLE "forms" ADD COLUMN "slug" text;--> statement-breakpoint
CREATE UNIQUE INDEX "forms_slug_uq" ON "forms" USING btree ("slug") WHERE "forms"."slug" > '';
