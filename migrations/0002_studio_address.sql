-- Migration 0002: Indirizzo studio e indicazioni citofono/accesso (rivelati solo dopo conferma prenotazione)
ALTER TABLE studios ADD COLUMN address TEXT;
ALTER TABLE studios ADD COLUMN address_notes TEXT;
