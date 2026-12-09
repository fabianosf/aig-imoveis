ALTER TABLE crm_tasks ADD COLUMN property_id integer REFERENCES properties(id) ON DELETE SET NULL;
ALTER TABLE crm_tasks ADD COLUMN location text NOT NULL DEFAULT '';
