ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Worked', 'Cancelled', 'Fallen Through'));
ALTER TABLE orders ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE horeca_leads ADD COLUMN status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Worked', 'Cancelled', 'Fallen Through'));
ALTER TABLE horeca_leads ADD COLUMN notes TEXT NOT NULL DEFAULT '';
