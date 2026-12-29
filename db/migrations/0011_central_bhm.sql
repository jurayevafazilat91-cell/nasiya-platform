CREATE TABLE "regulatory_parameters" (
	"key" text NOT NULL,
	"effective_from" date NOT NULL,
	"value" bigint NOT NULL,
	"document" text NOT NULL,
	"source_url" text NOT NULL,
	CONSTRAINT "regulatory_parameters_key_effective_from_pk" PRIMARY KEY("key","effective_from"),
	CONSTRAINT "regulatory_parameters_value_check" CHECK ("regulatory_parameters"."value" > 0)
);
--> statement-breakpoint
GRANT SELECT ON regulatory_parameters TO nasiya_app;--> statement-breakpoint
INSERT INTO regulatory_parameters (key, effective_from, value, document, source_url) VALUES
  ('bhm', '2026-09-01', 440000, 'UP-115, 2026-06-23', 'https://buxgalter.uz/publish/doc/text189777_razmery_brv_mrot_bvip_i_mpr_v_uzbekistane');
