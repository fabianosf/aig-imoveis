CREATE TABLE IF NOT EXISTS property_contracts (
 id serial PRIMARY KEY,
 property_id integer NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
 filename text NOT NULL,
 content bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS property_contracts_property_idx ON property_contracts(property_id);
