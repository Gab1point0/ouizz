-- À passer une fois le nouveau site en ligne : une page Ouizz restée ouverte avec l'ancien code
-- ne peut plus rien écraser ni supprimer. Son quiz reste dans son navigateur ; après rechargement, la nouvelle synchro s'en occupe.
create or replace function public.ouizz_put(secret text, quiz jsonb)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.ouizz_owner(secret);
  raise exception 'Cette page est une ancienne version d’Ouizz : recharge-la (touche F5) pour continuer à sauvegarder.';
end $$;

create or replace function public.ouizz_delete(secret text, quiz_id text, at bigint)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.ouizz_owner(secret);
  raise exception 'Cette page est une ancienne version d’Ouizz : recharge-la (touche F5) pour continuer à sauvegarder.';
end $$;
