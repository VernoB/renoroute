-- New measure_code values must commit before any insert uses them (Postgres 55P04).
-- The unpublished benchmark rows are in 00061_measure_benchmarks_seed.sql.

alter type public.measure_code add value if not exists 'ground_source_heat_pump';
alter type public.measure_code add value if not exists 'electrical_panel_upgrade';
alter type public.measure_code add value if not exists 'drain_water_heat_recovery';
