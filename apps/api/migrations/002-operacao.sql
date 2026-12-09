CREATE TABLE crm_teams (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT ''
);
CREATE TABLE crm_team_members (
  team_id integer REFERENCES crm_teams ON DELETE CASCADE,
  broker_id integer REFERENCES crm_brokers ON DELETE RESTRICT,
  PRIMARY KEY (team_id, broker_id)
);
CREATE TABLE crm_finance (
  id serial PRIMARY KEY,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('receita', 'despesa')),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  due_date date NOT NULL,
  paid boolean NOT NULL DEFAULT false,
  deal_id integer REFERENCES crm_deals ON DELETE RESTRICT
);
CREATE TABLE crm_commissions (
  id serial PRIMARY KEY,
  deal_id integer NOT NULL REFERENCES crm_deals ON DELETE RESTRICT,
  broker_id integer NOT NULL REFERENCES crm_brokers ON DELETE RESTRICT,
  base_cents integer NOT NULL CHECK (base_cents > 0),
  rate_bps integer NOT NULL CHECK (rate_bps BETWEEN 1 AND 10000),
  amount_cents integer GENERATED ALWAYS AS (round(base_cents::numeric * rate_bps / 10000)::integer) STORED,
  paid boolean NOT NULL DEFAULT false,
  UNIQUE (deal_id, broker_id)
);
CREATE TABLE crm_documents (
  id serial PRIMARY KEY,
  title text NOT NULL,
  client_id integer NOT NULL REFERENCES crm_clients ON DELETE RESTRICT,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 5 AND 5242880),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE crm_audit (
  id bigserial PRIMARY KEY,
  actor_id integer REFERENCES users ON DELETE SET NULL,
  entity text NOT NULL,
  record_key text NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION crm_write_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  actor integer := nullif(current_setting('aig.actor_id', true), '')::integer;
  record_id text;
BEGIN
  IF TG_TABLE_NAME = 'settings' THEN
    record_id := coalesce(NEW.key, OLD.key);
  ELSIF TG_TABLE_NAME = 'crm_team_members' THEN
    record_id := coalesce(NEW.team_id, OLD.team_id)::text || '/' || coalesce(NEW.broker_id, OLD.broker_id)::text;
  ELSE
    record_id := coalesce(NEW.id, OLD.id)::text;
  END IF;
  INSERT INTO crm_audit(actor_id, entity, record_key, operation)
  VALUES (actor, TG_TABLE_NAME, record_id, TG_OP);
  RETURN NULL;
END
$$;
DO $$
DECLARE entity text;
BEGIN
  FOREACH entity IN ARRAY ARRAY['properties','pages','leads','users','settings','crm_clients','crm_deals',
  'crm_brokers','crm_owners','crm_interactions','crm_tasks','crm_teams','crm_team_members',
  'crm_finance','crm_commissions','crm_documents']
  LOOP
    EXECUTE format('CREATE TRIGGER crm_audit_change AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION crm_write_audit()', entity);
  END LOOP;
END
$$;
CREATE INDEX crm_clients_broker_idx ON crm_clients(broker_id);
CREATE INDEX crm_tasks_client_date_idx ON crm_tasks(client_id, due_date);
CREATE INDEX crm_deals_client_idx ON crm_deals(client_id);
CREATE INDEX crm_documents_client_idx ON crm_documents(client_id);
