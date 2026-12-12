ALTER TABLE properties ADD COLUMN IF NOT EXISTS broker_id integer REFERENCES crm_brokers(id) ON DELETE SET NULL;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS key_code text;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS internal_notes text;
CREATE INDEX IF NOT EXISTS properties_broker_id_idx ON properties(broker_id);
