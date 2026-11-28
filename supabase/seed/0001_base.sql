-- Base seed: people (no passphrase hashes), the 25 days, empty door rows.
-- Contains no secrets and no personal content. Display names are placeholders;
-- update with: update jul.people set display_name = '...' where id = 'him';

insert into jul.people (id, display_name, tz, city, lat, lon, pass_hash) values
  ('him', 'Ham',   'America/Chicago',   'Des Moines', 41.5868, -93.6250, null),
  ('her', 'Hende', 'Europe/Copenhagen', 'København',  55.6761,  12.5683, null);

-- Door 0 = first Advent Sunday (Nov 29); doors 1–24 = Dec 1–24.
-- Advent Sundays: door 0, 6, 13, 20. Door 24 = juleaften finale.
insert into jul.days (door_no, unlock_date, kind, advent_sunday, default_extra)
select n,
       case when n = 0 then date '2026-11-29' else date '2026-11-30' + n end,
       case when n in (0, 6, 13, 20) then 'sunday' when n = 24 then 'finale' else 'daily' end,
       case n when 0 then 1 when 6 then 2 when 13 then 3 when 20 then 4 end,
       'none'
from generate_series(0, 24) as n;

-- Daily doors rotate the extra so tasks stay occasional: tradition, memory, tradition, memory, task, …
with daily as (
  select door_no, row_number() over (order by door_no) - 1 as i
  from jul.days where kind = 'daily'
)
update jul.days d
   set default_extra = (array['tradition','memory','tradition','memory','task'])[(daily.i % 5) + 1]
  from daily
 where d.door_no = daily.door_no;

-- One empty door per recipient per day, written by the partner.
insert into jul.doors (recipient_id, door_no, writer_id)
select p.id, d.door_no, jul.partner(p.id)
from jul.people p cross join jul.days d;
