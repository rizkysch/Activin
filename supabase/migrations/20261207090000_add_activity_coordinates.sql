alter table public.activities
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.activities
  add constraint activities_coordinates_pair_check
  check ((latitude is null and longitude is null) or (latitude is not null and longitude is not null)) not valid;

alter table public.activities
  add constraint activities_latitude_range_check
  check (latitude is null or latitude between -90 and 90) not valid;

alter table public.activities
  add constraint activities_longitude_range_check
  check (longitude is null or longitude between -180 and 180) not valid;
