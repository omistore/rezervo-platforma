-- Bizneset e reja miratohen automatikisht dhe marrin 10 ditë provë falas.
-- Ti vazhdon t'i menaxhosh nga paneli i adminit: Blloko, Zgjat abonimin etj.
alter table businesses alter column approved set default true;
alter table businesses alter column active_until set default (current_date + 10);

-- Opsionale: miraton edhe bizneset që janë aktualisht në pritje (nuk prek të bllokuarit).
-- Hiqi dy vizat para rreshtit poshtë nëse e do këtë.
-- update businesses set approved = true where approved = false and not blocked;

notify pgrst, 'reload schema';
