-- Prototype pour une base Supabase de validation. Appliquer en tant que propriétaire.
begin;
create schema cuisine_private;
revoke all on schema cuisine_private from public, anon, authenticated;
create table cuisine_private.foyer (
  id uuid primary key default gen_random_uuid(),
  nom text not null check(length(trim(nom)) between 1 and 100),
  revision bigint not null default 0,
  contenu jsonb not null default '{}' check(jsonb_typeof(contenu)='object')
);
create table cuisine_private.membre (
  foyer uuid references cuisine_private.foyer on delete cascade,
  personne uuid references auth.users on delete cascade,
  proprietaire boolean not null default false,
  primary key(foyer,personne)
);
create table cuisine_private.invitation (
  jeton uuid primary key default gen_random_uuid(),
  foyer uuid not null references cuisine_private.foyer on delete cascade,
  expire timestamptz not null default now()+interval '24 hours'
);
alter table cuisine_private.foyer enable row level security;
alter table cuisine_private.membre enable row level security;
alter table cuisine_private.invitation enable row level security;

create function public.cuisine_creer(nom text) returns uuid
language plpgsql security definer set search_path='' as $$
declare id uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  insert into cuisine_private.foyer(nom) values(nom) returning foyer.id into id;
  insert into cuisine_private.membre values(id,auth.uid(),true);
  return id;
end $$;

create function public.cuisine_inviter(cible uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare code uuid;
begin
  if not exists(select 1 from cuisine_private.membre where foyer=cible and personne=auth.uid() and proprietaire)
    then raise insufficient_privilege; end if;
  insert into cuisine_private.invitation(foyer) values(cible) returning jeton into code;
  return code;
end $$;

create function public.cuisine_rejoindre(code uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare cible uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  delete from cuisine_private.invitation where jeton=code and expire>now() returning foyer into cible;
  if cible is null then raise exception 'Invitation indisponible'; end if;
  insert into cuisine_private.membre values(cible,auth.uid(),false) on conflict do nothing;
  return cible;
end $$;

create function public.cuisine_lire(cible uuid) returns table(nom text,revision bigint,contenu jsonb)
language sql stable security definer set search_path='' as $$
  select f.nom,f.revision,f.contenu from cuisine_private.foyer f join cuisine_private.membre m on m.foyer=f.id
  where f.id=cible and m.personne=auth.uid()
$$;

create function public.cuisine_enregistrer(cible uuid,attendu bigint,donnees jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare version bigint;
begin
  if not exists(select 1 from cuisine_private.membre where foyer=cible and personne=auth.uid())
    then raise insufficient_privilege; end if;
  if donnees is null or jsonb_typeof(donnees)<>'object' or octet_length(donnees::text)>1000000
    then raise exception 'Document invalide'; end if;
  update cuisine_private.foyer set contenu=donnees,revision=revision+1 where id=cible and revision=attendu
    returning revision into version;
  if version is null then raise exception 'Révision modifiée' using errcode='40001'; end if;
  return version;
end $$;

create function public.cuisine_foyers() returns table(id uuid,nom text,proprietaire boolean)
language sql stable security definer set search_path='' as $$
 select f.id,f.nom,m.proprietaire from cuisine_private.foyer f join cuisine_private.membre m on m.foyer=f.id
 where m.personne=auth.uid() order by f.nom,f.id
$$;
revoke all on function public.cuisine_foyers() from public,anon;
grant execute on function public.cuisine_foyers() to authenticated;
revoke all on function public.cuisine_creer(text),public.cuisine_inviter(uuid),public.cuisine_rejoindre(uuid),
  public.cuisine_lire(uuid),public.cuisine_enregistrer(uuid,bigint,jsonb) from public,anon;
grant execute on function public.cuisine_creer(text),public.cuisine_inviter(uuid),public.cuisine_rejoindre(uuid),
  public.cuisine_lire(uuid),public.cuisine_enregistrer(uuid,bigint,jsonb) to authenticated;
commit;
