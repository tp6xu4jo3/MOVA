begin;

create table public.mova_v2_stations (
 id smallint primary key, name_zh text not null, name_en text not null, capacity smallint not null check(capacity>0)
);
insert into public.mova_v2_stations values
(0,'市政府捷運站','City Hall MRT',7),(1,'信義百貨商圈站','Xinyi shopping district',6),
(2,'台北101站','Taipei 101',8),(3,'象山捷運站','Xiangshan MRT',6),
(4,'象山登山口站','Xiangshan trailhead',6),(5,'四四南村站','44 South Village',5);
create table public.mova_v2_robots (
 id text primary key, station_id smallint references public.mova_v2_stations(id),
 battery numeric(5,2) not null check(battery between 0 and 100),
 status text not null check(status in ('ready','reserved','active','charging','maintenance')),
 updated_at timestamptz not null default now(),
 check((status='active' and station_id is null) or (status<>'active' and station_id is not null))
);
insert into public.mova_v2_robots(id,station_id,battery,status) values
('R1-001',0,100,'ready'),('R1-002',0,88,'ready'),('R1-003',0,76,'ready'),('R1-004',0,65,'ready'),
('R1-011',1,95,'ready'),('R1-012',1,87,'ready'),('R1-013',1,72,'ready'),
('R1-021',2,100,'ready'),('R1-022',2,92,'ready'),('R1-023',2,85,'ready'),('R1-024',2,73,'ready'),('R1-025',2,60,'ready'),
('R1-031',3,100,'ready'),('R1-032',3,85,'ready'),('R1-041',4,98,'ready'),('R1-042',4,90,'ready'),('R1-043',4,70,'ready');
create table public.mova_v2_rentals (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 robot_id text not null references public.mova_v2_robots(id), pickup_station smallint not null references public.mova_v2_stations(id),
 return_station smallint references public.mova_v2_stations(id), status text not null check(status in ('reserved','active','completed','cancelled')),
 reserved_at timestamptz not null default now(), started_at timestamptz, ended_at timestamptz,
 load_kg numeric(5,2) not null default 0 check(load_kg between 0 and 15),
 distance_m numeric(12,2) not null default 0 check(distance_m>=0), swaps int not null default 0,
 fee_ntd int not null default 0
);
create unique index mova_v2_one_open_user on public.mova_v2_rentals(user_id) where status in ('reserved','active');
create unique index mova_v2_one_open_robot on public.mova_v2_rentals(robot_id) where status in ('reserved','active');
create index mova_v2_history_idx on public.mova_v2_rentals(user_id,ended_at desc) where status='completed';
create index mova_v2_robot_station_idx on public.mova_v2_robots(station_id,status);
create table public.mova_v2_events (
 id bigint generated always as identity primary key, rental_id uuid not null references public.mova_v2_rentals(id),
 event_type text not null, robot_id text not null references public.mova_v2_robots(id), station_id smallint references public.mova_v2_stations(id),
 battery numeric(5,2), created_at timestamptz not null default now()
);
create index mova_v2_events_rental_idx on public.mova_v2_events(rental_id);
alter table public.mova_v2_stations enable row level security;
alter table public.mova_v2_robots enable row level security;
alter table public.mova_v2_rentals enable row level security;
alter table public.mova_v2_events enable row level security;
-- All reads/writes are scoped by RPC; no direct table access.
revoke all on public.mova_v2_stations,public.mova_v2_robots,public.mova_v2_rentals,public.mova_v2_events from anon,authenticated;
create function public.mova_v2_snapshot() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('units',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'station',coalesce(r.station_id,-1),
 'battery',case when r.status='charging' then least(100,r.battery+extract(epoch from now()-r.updated_at)*0.02) else r.battery end,
 'status',case when r.status='charging' and r.battery+extract(epoch from now()-r.updated_at)*0.02>=80 then 'ready'
 when r.status='reserved' and exists(select 1 from public.mova_v2_rentals q where q.robot_id=r.id and q.status='reserved' and q.reserved_at<now()-interval '5 minutes') then 'ready'
 else r.status end) order by r.id) from public.mova_v2_robots r),'[]'::jsonb),
 'rental',(select to_jsonb(q)-'user_id' from public.mova_v2_rentals q where q.user_id=auth.uid() and (q.status='active' or (q.status='reserved' and q.reserved_at>=now()-interval '5 minutes')) limit 1));
$$;
create function public.mova_v2_history(p_limit int default 20,p_before timestamptz default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)-'user_id' order by q.ended_at desc),'[]'::jsonb) from
 (select * from public.mova_v2_rentals where user_id=auth.uid() and status='completed' and (p_before is null or ended_at<p_before) order by ended_at desc limit least(50,greatest(1,p_limit))) q;
$$;
create function public.mova_v2_transition(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); rr public.mova_v2_rentals%rowtype; rob public.mova_v2_robots%rowtype; nextrob public.mova_v2_robots%rowtype;
 sid smallint; rid text; b numeric; d numeric; cap smallint; occupied int;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 -- One small pilot: serialize inventory changes atomically; no polling or position writes.
 perform pg_advisory_xact_lock(394222);
 update public.mova_v2_robots set status='ready',updated_at=now() where status='reserved' and id in
 (select robot_id from public.mova_v2_rentals where status='reserved' and reserved_at<now()-interval '5 minutes');
 update public.mova_v2_rentals set status='cancelled',ended_at=now() where status='reserved' and reserved_at<now()-interval '5 minutes';
 update public.mova_v2_robots set status='ready',battery=least(100,battery+extract(epoch from now()-updated_at)*0.02),updated_at=now()
 where status='charging' and battery+extract(epoch from now()-updated_at)*0.02>=80;
 select * into rr from public.mova_v2_rentals where user_id=uid and status in ('reserved','active') for update;
 if p_action='reserve' then
  rid:=p_payload->>'robot_id';
  if rr.id is not null then
   if rr.status='reserved' and rr.robot_id=rid then return public.mova_v2_snapshot(); end if;
   raise exception 'You already have an open rental';
  end if;
  select * into rob from public.mova_v2_robots where id=rid for update;
  if rob.id is null or rob.status<>'ready' or rob.battery<15 then raise exception 'Robot unavailable'; end if;
  d:=coalesce((p_payload->>'load_kg')::numeric,0);
  if d<0 or d>15 then raise exception 'Load exceeds simulated limit'; end if;
  insert into public.mova_v2_rentals(user_id,robot_id,pickup_station,status,load_kg) values(uid,rid,rob.station_id,'reserved',d) returning * into rr;
  update public.mova_v2_robots set status='reserved',updated_at=now() where id=rid;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'reserve',rid,rob.station_id,rob.battery);
 elsif p_action='cancel' then
  if rr.id is null then return public.mova_v2_snapshot(); end if;
  if rr.status<>'reserved' then raise exception 'Cannot cancel active rental'; end if;
  update public.mova_v2_robots set status='ready',updated_at=now() where id=rr.robot_id;
  update public.mova_v2_rentals set status='cancelled',ended_at=now() where id=rr.id;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id) values(rr.id,'cancel',rr.robot_id,rr.pickup_station);
 elsif p_action='start' then
  if rr.status='active' then return public.mova_v2_snapshot(); end if;
  if rr.id is null or rr.status<>'reserved' then raise exception 'Reservation expired or missing'; end if;
  update public.mova_v2_robots set station_id=null,status='active',updated_at=now() where id=rr.robot_id;
  update public.mova_v2_rentals set status='active',started_at=now() where id=rr.id;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id) values(rr.id,'start',rr.robot_id,rr.pickup_station);
 elsif p_action in ('swap','finish') then
  if rr.id is null or rr.status<>'active' then
   if p_action='finish' and exists(select 1 from public.mova_v2_rentals where user_id=uid and id=(p_payload->>'rental_id')::uuid and status='completed') then return public.mova_v2_snapshot(); end if;
   raise exception 'No active rental';
  end if;
  if rr.id::text is distinct from p_payload->>'rental_id' then raise exception 'Rental mismatch'; end if;
  if rr.robot_id is distinct from p_payload->>'robot_id' then raise exception 'Robot changed; refresh first'; end if;
  sid:=(p_payload->>'station_id')::smallint;
  select capacity into cap from public.mova_v2_stations where id=sid;
  if cap is null then raise exception 'Invalid station'; end if;
  select count(*) into occupied from public.mova_v2_robots where station_id=sid;
  if occupied>=cap then raise exception 'No return slot'; end if;
  select * into rob from public.mova_v2_robots where id=rr.robot_id for update;
  b:=least(rob.battery,greatest(0,coalesce((p_payload->>'battery')::numeric,rob.battery)));
  -- Position and battery are simulated by client; not trusted telemetry. Limit values and keep monotonic distance.
  d:=greatest(rr.distance_m,least(1000000,greatest(0,coalesce((p_payload->>'distance_m')::numeric,0))));
  if p_action='swap' then
   select * into nextrob from public.mova_v2_robots where station_id=sid and status='ready' and battery>=60 order by battery desc,id limit 1 for update;
   if nextrob.id is null then raise exception 'No charged robot'; end if;
   update public.mova_v2_robots set station_id=sid,battery=b,status='charging',updated_at=now() where id=rr.robot_id;
   update public.mova_v2_robots set station_id=null,status='active',updated_at=now() where id=nextrob.id;
   update public.mova_v2_rentals set robot_id=nextrob.id,distance_m=d,swaps=swaps+1 where id=rr.id;
   insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'swap_out',rr.robot_id,sid,b),(rr.id,'swap_in',nextrob.id,sid,nextrob.battery);
  else
   update public.mova_v2_robots set station_id=sid,battery=b,status=case when b<80 then 'charging' else 'ready' end,updated_at=now() where id=rr.robot_id;
   update public.mova_v2_rentals set status='completed',return_station=sid,ended_at=now(),distance_m=d,
    fee_ntd=30+ceil(greatest(0,extract(epoch from now()-rr.started_at))/60)::int*5 where id=rr.id;
   insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'finish',rr.robot_id,sid,b);
  end if;
 else raise exception 'Unknown action'; end if;
 return public.mova_v2_snapshot();
end; $$;
revoke all on function public.mova_v2_snapshot() from public,anon,authenticated;
revoke all on function public.mova_v2_history(int,timestamptz) from public,anon,authenticated;
revoke all on function public.mova_v2_transition(text,jsonb) from public,anon,authenticated;
grant execute on function public.mova_v2_snapshot() to anon,authenticated;
grant execute on function public.mova_v2_history(int,timestamptz) to authenticated;
grant execute on function public.mova_v2_transition(text,jsonb) to authenticated;

alter table public.mova_v2_rentals add column start_fee_ntd integer not null default 30 check(start_fee_ntd>=0), add column minute_fee_ntd integer not null default 5 check(minute_fee_ntd>=0);
alter table public.mova_v2_rentals alter column start_fee_ntd set default 45, alter column minute_fee_ntd set default 8;
alter table public.mova_v2_rentals add column dispatch_node smallint check(dispatch_node in (8,10,13,15,20,23));
create or replace function public.mova_v2_transition(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); rr public.mova_v2_rentals%rowtype; rob public.mova_v2_robots%rowtype; nextrob public.mova_v2_robots%rowtype;
 sid smallint; rid text; b numeric; d numeric; cap smallint; occupied int;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 -- One small pilot: serialize inventory changes atomically; no polling or position writes.
 perform pg_advisory_xact_lock(394222);
 update public.mova_v2_robots set status='ready',updated_at=now() where status='reserved' and id in
 (select robot_id from public.mova_v2_rentals where status='reserved' and reserved_at<now()-interval '5 minutes');
 update public.mova_v2_rentals set status='cancelled',ended_at=now() where status='reserved' and reserved_at<now()-interval '5 minutes';
 update public.mova_v2_robots set status='ready',battery=least(100,battery+extract(epoch from now()-updated_at)*0.02),updated_at=now()
 where status='charging' and battery+extract(epoch from now()-updated_at)*0.02>=80;
 select * into rr from public.mova_v2_rentals where user_id=uid and status in ('reserved','active') for update;
 if p_action='reserve' then
  rid:=p_payload->>'robot_id';
  if rr.id is not null then
   if rr.status='reserved' and rr.robot_id=rid then return public.mova_v2_snapshot(); end if;
   raise exception 'You already have an open rental';
  end if;
  select * into rob from public.mova_v2_robots where id=rid for update;
  if rob.id is null or rob.status<>'ready' or rob.battery<15 then raise exception 'Robot unavailable'; end if;
  d:=coalesce((p_payload->>'load_kg')::numeric,0);
  if d<0 or d>15 then raise exception 'Load exceeds simulated limit'; end if;
  insert into public.mova_v2_rentals(user_id,robot_id,pickup_station,status,load_kg,dispatch_node) values(uid,rid,rob.station_id,'reserved',d,(p_payload->>'dispatch_node')::smallint) returning * into rr;
  update public.mova_v2_robots set status='reserved',updated_at=now() where id=rid;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'reserve',rid,rob.station_id,rob.battery);
 elsif p_action='cancel' then
  if rr.id is null then return public.mova_v2_snapshot(); end if;
  if rr.status<>'reserved' then raise exception 'Cannot cancel active rental'; end if;
  update public.mova_v2_robots set status='ready',updated_at=now() where id=rr.robot_id;
  update public.mova_v2_rentals set status='cancelled',ended_at=now() where id=rr.id;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id) values(rr.id,'cancel',rr.robot_id,rr.pickup_station);
 elsif p_action='start' then
  if rr.status='active' then return public.mova_v2_snapshot(); end if;
  if rr.id is null or rr.status<>'reserved' then raise exception 'Reservation expired or missing'; end if;
  if rr.dispatch_node is not null and now()<rr.reserved_at+interval '6 seconds' then raise exception 'Robot still arriving'; end if;
  update public.mova_v2_robots set station_id=null,status='active',updated_at=now() where id=rr.robot_id;
  update public.mova_v2_rentals set status='active',started_at=now() where id=rr.id;
  insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id) values(rr.id,'start',rr.robot_id,rr.pickup_station);
 elsif p_action in ('swap','finish') then
  if rr.id is null or rr.status<>'active' then
   if p_action='finish' and exists(select 1 from public.mova_v2_rentals where user_id=uid and id=(p_payload->>'rental_id')::uuid and status='completed') then return public.mova_v2_snapshot(); end if;
   raise exception 'No active rental';
  end if;
  if rr.id::text is distinct from p_payload->>'rental_id' then raise exception 'Rental mismatch'; end if;
  if rr.robot_id is distinct from p_payload->>'robot_id' then raise exception 'Robot changed; refresh first'; end if;
  sid:=(p_payload->>'station_id')::smallint;
  select capacity into cap from public.mova_v2_stations where id=sid;
  if cap is null then raise exception 'Invalid station'; end if;
  select count(*) into occupied from public.mova_v2_robots where station_id=sid;
  if occupied>=cap then raise exception 'No return slot'; end if;
  select * into rob from public.mova_v2_robots where id=rr.robot_id for update;
  b:=least(rob.battery,greatest(0,coalesce((p_payload->>'battery')::numeric,rob.battery)));
  -- Position and battery are simulated by client; not trusted telemetry. Limit values and keep monotonic distance.
  d:=greatest(rr.distance_m,least(1000000,greatest(0,coalesce((p_payload->>'distance_m')::numeric,0))));
  if p_action='swap' then
   select * into nextrob from public.mova_v2_robots where station_id=sid and status='ready' and battery>=60 order by battery desc,id limit 1 for update;
   if nextrob.id is null then raise exception 'No charged robot'; end if;
   update public.mova_v2_robots set station_id=sid,battery=b,status='charging',updated_at=now() where id=rr.robot_id;
   update public.mova_v2_robots set station_id=null,status='active',updated_at=now() where id=nextrob.id;
   update public.mova_v2_rentals set robot_id=nextrob.id,distance_m=d,swaps=swaps+1 where id=rr.id;
   insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'swap_out',rr.robot_id,sid,b),(rr.id,'swap_in',nextrob.id,sid,nextrob.battery);
  else
   update public.mova_v2_robots set station_id=sid,battery=b,status=case when b<80 then 'charging' else 'ready' end,updated_at=now() where id=rr.robot_id;
   update public.mova_v2_rentals set status='completed',return_station=sid,ended_at=now(),distance_m=d,
    fee_ntd=rr.start_fee_ntd+ceil(greatest(0,extract(epoch from now()-rr.started_at))/60)::int*rr.minute_fee_ntd where id=rr.id;
   insert into public.mova_v2_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'finish',rr.robot_id,sid,b);
  end if;
 else raise exception 'Unknown action'; end if;
 return public.mova_v2_snapshot();
end; $$;

commit;
