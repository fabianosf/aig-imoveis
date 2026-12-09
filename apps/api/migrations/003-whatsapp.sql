CREATE TABLE crm_whatsapp_messages (
  id serial PRIMARY KEY,
  client_id integer NOT NULL REFERENCES crm_clients ON DELETE RESTRICT,
  provider_id text UNIQUE,
  template text NOT NULL,
  status text NOT NULL CHECK (status IN ('enviando','aceita','recusada','incerta')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER crm_audit_change AFTER INSERT OR UPDATE OR DELETE ON crm_whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION crm_write_audit();
