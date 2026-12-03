select p.proname, n.nspname, (p.prosrc ilike '%sparkline%') spark, (p.prosrc ~* '\yplatforms\y') plat, (p.prosrc ~* '\ynetworks\y') nets
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','private') and (p.prosrc ilike '%sparkline%' or p.prosrc ~* '\yplatforms\y' or p.prosrc ~* '\ynetworks\y') order by 1;
