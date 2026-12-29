-- Extraction notes hold unconfirmed names and review reasons. Only the server reads them, for admins.
revoke select on public.decks from authenticated;
grant select (id, sha256, storage_path, original_name, pitch_id, kind, status, uploaded_by, created_at) on public.decks to authenticated;
