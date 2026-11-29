begin;
alter table public.mova_rentals add column start_fee_ntd integer not null default 30 check(start_fee_ntd>=0), add column minute_fee_ntd integer not null default 5 check(minute_fee_ntd>=0);
alter table public.mova_rentals alter column start_fee_ntd set default 45, alter column minute_fee_ntd set default 8;
create or replace function public.mova_transition(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); rr public.mova_rentals%rowtype; rob public.mova_robots%rowtype; nextrob public.mova_robots%rowtype;
 sid smallint; rid text; b numeric; d numeric; cap smallint; occupied int;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 -- One small pilot: serialize inventory changes atomically; no polling or position writes.
 perform pg_advisory_xact_lock(394221);
 update public.mova_robots set status='ready',updated_at=now() where status='reserved' and id in
 (select robot_id from public.mova_rentals where status='reserved' and reserved_at<now()-interval '5 minutes');
 update public.mova_rentals set status='cancelled',ended_at=now() where status='reserved' and reserved_at<now()-interval '5 minutes';
 update public.mova_robots set status='ready',battery=least(100,battery+extract(epoch from now()-updated_at)*0.02),updated_at=now()
 where status='charging' and battery+extract(epoch from now()-updated_at)*0.02>=80;
 select * into rr from public.mova_rentals where user_id=uid and status in ('reserved','active') for update;
 if p_action='reserve' then
  rid:=p_payload->>'robot_id';
  if rr.id is not null then
   if rr.status='reserved' and rr.robot_id=rid then return public.mova_snapshot(); end if;
   raise exception 'You already have an open rental';
  end if;
  select * into rob from public.mova_robots where id=rid for update;
  if rob.id is null or rob.status<>'ready' or rob.battery<15 then raise exception 'Robot unavailable'; end if;
  d:=coalesce((p_payload->>'load_kg')::numeric,0);
  if d<0 or d>15 then raise exception 'Load exceeds simulated limit'; end if;
  insert into public.mova_rentals(user_id,robot_id,pickup_station,status,load_kg) values(uid,rid,rob.station_id,'reserved',d) returning * into rr;
  update public.mova_robots set status='reserved',updated_at=now() where id=rid;
  insert into public.mova_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'reserve',rid,rob.station_id,rob.battery);
 elsif p_action='cancel' then
  if rr.id is null then return public.mova_snapshot(); end if;
  if rr.status<>'reserved' then raise exception 'Cannot cancel active rental'; end if;
  update public.mova_robots set status='ready',updated_at=now() where id=rr.robot_id;
  update public.mova_rentals set status='cancelled',ended_at=now() where id=rr.id;
  insert into public.mova_events(rental_id,event_type,robot_id,station_id) values(rr.id,'cancel',rr.robot_id,rr.pickup_station);
 elsif p_action='start' then
  if rr.status='active' then return public.mova_snapshot(); end if;
  if rr.id is null or rr.status<>'reserved' then raise exception 'Reservation expired or missing'; end if;
  update public.mova_robots set station_id=null,status='active',updated_at=now() where id=rr.robot_id;
  update public.mova_rentals set status='active',started_at=now() where id=rr.id;
  insert into public.mova_events(rental_id,event_type,robot_id,station_id) values(rr.id,'start',rr.robot_id,rr.pickup_station);
 elsif p_action in ('swap','finish') then
  if rr.id is null or rr.status<>'active' then
   if p_action='finish' and exists(select 1 from public.mova_rentals where user_id=uid and id=(p_payload->>'rental_id')::uuid and status='completed') then return public.mova_snapshot(); end if;
   raise exception 'No active rental';
  end if;
  if rr.id::text is distinct from p_payload->>'rental_id' then raise exception 'Rental mismatch'; end if;
  if rr.robot_id is distinct from p_payload->>'robot_id' then raise exception 'Robot changed; refresh first'; end if;
  sid:=(p_payload->>'station_id')::smallint;
  select capacity into cap from public.mova_stations where id=sid;
  if cap is null then raise exception 'Invalid station'; end if;
  select count(*) into occupied from public.mova_robots where station_id=sid;
  if occupied>=cap then raise exception 'No return slot'; end if;
  select * into rob from public.mova_robots where id=rr.robot_id for update;
  b:=least(rob.battery,greatest(0,coalesce((p_payload->>'battery')::numeric,rob.battery)));
  -- Position and battery are simulated by client; not trusted telemetry. Limit values and keep monotonic distance.
  d:=greatest(rr.distance_m,least(1000000,greatest(0,coalesce((p_payload->>'distance_m')::numeric,0))));
  if p_action='swap' then
   select * into nextrob from public.mova_robots where station_id=sid and status='ready' and battery>=60 order by battery desc,id limit 1 for update;
   if nextrob.id is null then raise exception 'No charged robot'; end if;
   update public.mova_robots set station_id=sid,battery=b,status='charging',updated_at=now() where id=rr.robot_id;
   update public.mova_robots set station_id=null,status='active',updated_at=now() where id=nextrob.id;
   update public.mova_rentals set robot_id=nextrob.id,distance_m=d,swaps=swaps+1 where id=rr.id;
   insert into public.mova_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'swap_out',rr.robot_id,sid,b),(rr.id,'swap_in',nextrob.id,sid,nextrob.battery);
  else
   update public.mova_robots set station_id=sid,battery=b,status=case when b<80 then 'charging' else 'ready' end,updated_at=now() where id=rr.robot_id;
   update public.mova_rentals set status='completed',return_station=sid,ended_at=now(),distance_m=d,
    fee_ntd=rr.start_fee_ntd+ceil(greatest(0,extract(epoch from now()-rr.started_at))/60)::int*rr.minute_fee_ntd where id=rr.id;
   insert into public.mova_events(rental_id,event_type,robot_id,station_id,battery) values(rr.id,'finish',rr.robot_id,sid,b);
  end if;
 else raise exception 'Unknown action'; end if;
 return public.mova_snapshot();
end; $$;
commit;
