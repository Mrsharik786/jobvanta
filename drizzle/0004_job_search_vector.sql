ALTER TABLE "jobs" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
	setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
	setweight(to_tsvector('english', coalesce("company_name", '')), 'A') ||
	setweight(to_tsvector('english', coalesce("category", '') || ' ' || coalesce("industry", '') || ' ' || coalesce("location", '')), 'B') ||
	setweight(to_tsvector('english', coalesce("description", '')), 'C')
) STORED;
--> statement-breakpoint
CREATE INDEX "jobs_search_vector_idx" ON "jobs" USING gin ("search_vector");
