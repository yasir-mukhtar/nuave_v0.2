-- Spec 032 R-15: Kirim releases one reviewed version of a `fakta` report, and
-- that version gets one private link and one email. Additive only: two
-- nullable columns, no table rebuild, no CHECK change.
--
-- release_version: the version Kirim released (a hash of the saved report
--   record the review card showed). Set once; a second Kirim for the same
--   version reuses everything below.
-- release_link_pending: the link secret of that version, kept only until the
--   email service has accepted the email, so every retry (a second click, a
--   crash after the email was accepted) sends the same link with the same
--   idempotency key. It is cleared when the order becomes delivered, or when
--   the founder closes it; only the hash (link_hash) stays.
ALTER TABLE orders ADD COLUMN release_version TEXT;
ALTER TABLE orders ADD COLUMN release_link_pending TEXT;
