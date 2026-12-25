ALTER TABLE "jobs" ADD COLUMN "remote_scope" text DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
CREATE INDEX "jobs_remote_scope_idx" ON "jobs" USING btree ("remote_scope");--> statement-breakpoint
-- Backfill remote eligibility for existing remote listings from their location and description text.
UPDATE "jobs" SET "remote_scope" = 'WORLDWIDE'
WHERE ("is_remote" = true OR "workplace_type" = 'REMOTE')
  AND (
    lower("location") ~ '(worldwide|anywhere|global|globally|all locations|all countries|international|everywhere)'
    OR lower(left("description", 4000)) ~ '(work from anywhere|anywhere in the world|from anywhere in the world|remote[[:space:]]*\((worldwide|global|anywhere)\)|(worldwide|global)[[:space:]]+remote|remote[[:space:]]+(worldwide|globally)|hiring[[:space:]]+(worldwide|globally|anywhere)|open to (candidates|applicants|people)?[[:space:]]*(worldwide|globally|from anywhere|anywhere)|regardless of (your )?(location|where you live)|no (location|geographic|geographical) restrictions?|available (worldwide|globally)|location:[[:space:]]*(worldwide|anywhere|global))'
  );--> statement-breakpoint
UPDATE "jobs" SET "remote_scope" = 'REGION'
WHERE ("is_remote" = true OR "workplace_type" = 'REMOTE')
  AND "remote_scope" = 'UNKNOWN'
  AND (
    lower("location") ~ '(^|[^a-z])(emea|europe|european union|eu|eea|apac|asia[- ]pacific|asia|latam|latin america|south america|central america|north america|americas|africa|middle east|mena|nordics|dach|anz|benelux|oceania|southeast asia|caribbean)([^a-z]|$)'
    OR lower(left("description", 4000)) ~ '(must (be )?(based|located|reside|live)|you (must|need to|should) (be based|be located|reside|live)|(candidates?|applicants?) (must be )?(based|located|residing|reside|live)|open to (candidates |applicants )?(in|from)|hiring in|hiring (only )?in|only hiring in|only (open to )?(candidates |applicants )?(in|from)|residents? of|eligible to work in|authorized to work in|work authorization in|only available in|available only in|restricted to)[^.]{0,50}(^|[^a-z])(emea|europe|european union|eu|eea|apac|asia[- ]pacific|asia|latam|latin america|south america|central america|north america|americas|africa|middle east|mena|nordics|dach|anz|benelux|oceania|southeast asia|caribbean)([^a-z]|$)'
  );--> statement-breakpoint
UPDATE "jobs" SET "remote_scope" = 'COUNTRY'
WHERE ("is_remote" = true OR "workplace_type" = 'REMOTE')
  AND "remote_scope" = 'UNKNOWN'
  AND (
    lower("location") ~ '(united states|usa|u\.s\.|united kingdom|england|scotland|wales|northern ireland|canada|australia|new zealand|germany|deutschland|france|netherlands|india|spain|italy|poland|brazil|mexico|singapore|japan|switzerland|sweden|ireland|estonia|portugal|argentina|colombia|philippines|nigeria|kenya|south africa|pakistan|bangladesh|indonesia|ukraine|romania|czechia|czech republic|denmark|norway|finland|austria|belgium|israel|turkey|türkiye|united arab emirates|saudi arabia|south korea|taiwan|hong kong|vietnam|viet nam|thailand|malaysia|chile|peru|egypt|morocco|ghana|(^|[^a-z0-9])(us|uk|uae)([^a-z0-9]|$)|,[[:space:]]*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu)([^a-z0-9]|$))'
    OR lower(left("description", 4000)) ~ '((must (be )?(based|located|reside|live)|you (must|need to|should) (be based|be located|reside|live)|(candidates?|applicants?) (must be )?(based|located|residing|reside|live)|open to (candidates |applicants )?(in|from)|hiring in|hiring (only )?in|only hiring in|only (open to )?(candidates |applicants )?(in|from)|residents? of|eligible to work in|authorized to work in|work authorization in|only available in|available only in|restricted to)[^.]{0,50}(united states|usa|u\.s\.|united kingdom|canada|australia|germany|france|netherlands|india|spain|italy|poland|brazil|mexico|singapore|japan|switzerland|sweden|ireland|new zealand|(^|[^a-z0-9])(us|uk|uae)([^a-z0-9]|$))|(^|[^a-z0-9])(us|uk|eu)[- ]based (candidates?|applicants?|residents?|only)([^a-z0-9]|$))'
  );