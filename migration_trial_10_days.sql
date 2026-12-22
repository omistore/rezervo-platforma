-- Regjistrimet e reja marrin 10 ditë provë falas. Nuk ndryshon abonimet ekzistuese.
alter table businesses
  alter column active_until set default (current_date + 10);
