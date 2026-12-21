-- Keep the generated activity ID in the id column; remove the copied ID suffix from display titles.
update public.activities
set title = regexp_replace(title, ' #[0-9]+$', '')
where title ~ ' #[0-9]+$';
