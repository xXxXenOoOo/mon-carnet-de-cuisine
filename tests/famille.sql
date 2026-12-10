-- Exécuter uniquement sur une base PostgreSQL de test vide.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('test.user_id',true),'')::uuid
$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
\ir ../famille/schema.sql
set role authenticated;
do $$
declare a uuid; b uuid; code uuid;
begin
 perform set_config('test.user_id','00000000-0000-0000-0000-000000000001',false);
 a:=public.cuisine_creer('Maison A');
 code:=public.cuisine_inviter(a);
 perform set_config('test.user_id','00000000-0000-0000-0000-000000000002',false);
 b:=public.cuisine_creer('Maison B');
 assert not exists(select from public.cuisine_lire(a));
 begin perform public.cuisine_enregistrer(a,0,'{}');raise exception 'Écriture étrangère acceptée';exception when insufficient_privilege then null;end;
 begin perform public.cuisine_inviter(a);raise exception 'Invitation étrangère acceptée';exception when insufficient_privilege then null;end;
 assert (select count(*)=1 from public.cuisine_foyers());
 assert public.cuisine_rejoindre(code)=a;
 assert (select count(*)=2 from public.cuisine_foyers());
 assert public.cuisine_enregistrer(a,0,'{"menus":[]}')=1;
 begin perform public.cuisine_enregistrer(a,0,'{}');raise exception 'Conflit ignoré';exception when serialization_failure then null;end;
 begin perform public.cuisine_inviter(a);raise exception 'Invitation par membre acceptée';exception when insufficient_privilege then null;end;
 begin perform public.cuisine_rejoindre(code);raise exception 'Invitation réutilisée';exception when raise_exception then if sqlerrm<>'Invitation indisponible' then raise;end if;end;
 assert (select revision=0 from public.cuisine_lire(b));
 assert not has_schema_privilege('authenticated','cuisine_private','usage');
 assert not has_function_privilege('anon','public.cuisine_lire(uuid)','execute');
end $$;
