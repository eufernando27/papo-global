create table profiles(id uuid primary key references auth.users on delete cascade, display_name text not null default 'Visitante', avatar_url text, is_vip boolean not null default false, vip_until timestamptz, created_at timestamptz default now());
create table rooms(id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, topic text not null, language text not null, level text not null default 'Qualquer nível', max_participants int not null default 8 check (max_participants between 2 and 15), created_at timestamptz default now());
create table room_participants(room_id uuid references rooms(id) on delete cascade, user_id uuid references profiles(id) on delete cascade, peer_id text, role text not null default 'member', joined_at timestamptz default now(), primary key(room_id,user_id));
create table messages(id bigint generated always as identity primary key, room_id uuid references rooms(id) on delete cascade, user_id uuid references profiles(id) on delete set null, author_name text, author_vip boolean default false, content text not null, system boolean default false, created_at timestamptz default now());
create table friendships(follower_id uuid references profiles(id) on delete cascade, followed_id uuid references profiles(id) on delete cascade, created_at timestamptz default now(), primary key(follower_id,followed_id), check(follower_id<>followed_id));

create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,display_name) values(new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1))); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function guard_profile() returns trigger language plpgsql as $$
begin if not new.is_vip and (new.display_name is distinct from old.display_name or new.avatar_url is distinct from old.avatar_url) then raise exception 'Recurso exclusivo VIP'; end if; return new; end $$;
create trigger guard_profile_t before update on profiles for each row execute function guard_profile();

alter table profiles enable row level security; alter table rooms enable row level security; alter table room_participants enable row level security; alter table messages enable row level security; alter table friendships enable row level security;
create policy "p_sel" on profiles for select using (true);
create policy "p_upd" on profiles for update to authenticated using (auth.uid()=id);
create policy "r_sel" on rooms for select using (true);
create policy "r_ins" on rooms for insert to authenticated with check (auth.uid()=owner_id);
create policy "r_upd" on rooms for update to authenticated using (auth.uid()=owner_id);
create policy "r_del" on rooms for delete to authenticated using (true);
create policy "rp_sel" on room_participants for select using (true);
create policy "rp_all" on room_participants for all to authenticated using (true) with check (true);
create policy "m_sel" on messages for select to authenticated using (true);
create policy "m_ins" on messages for insert to authenticated with check (auth.uid()=user_id);
create policy "f_sel" on friendships for select using (true);
create policy "f_ins" on friendships for insert to authenticated with check (auth.uid()=follower_id);
create policy "f_del" on friendships for delete to authenticated using (auth.uid()=follower_id);

alter publication supabase_realtime add table profiles, rooms, room_participants, messages, friendships;

insert into storage.buckets(id,name,public) values('avatars','avatars',true) on conflict do nothing;
create policy "av_read" on storage.objects for select using (bucket_id='avatars');
create policy "av_ins" on storage.objects for insert to authenticated with check (bucket_id='avatars');
create policy "av_upd" on storage.objects for update to authenticated using (bucket_id='avatars');
