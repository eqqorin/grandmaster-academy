-- SQL Editor only. Best-effort tab/day conversions. A prior bit means that
-- stage came first, so a direct visit to another page cannot inflate the rate.
with counts as (
  select day,
    sum(total) filter(where event='importer_used') as imports,
    sum(total) filter(where event='review_completed') as reviews,
    sum(total) filter(where event='comeback_won') as saves,
    sum(total) filter(where event='share_clicked') as shares,
    sum(total) filter(where event='guest_converted') as signups,
    sum(total) filter(where event='review_completed' and (prior & 1)=1) as reviewed_import,
    sum(total) filter(where event='share_clicked' and (prior & 2)=2) as shared_review,
    sum(total) filter(where event='guest_converted' and (prior & 1)=1) as converted_import
  from public.growth_funnel group by day
)
select day,coalesce(imports,0) as imports,coalesce(reviews,0) as reviews,
  coalesce(saves,0) as saves,coalesce(shares,0) as shares,coalesce(signups,0) as signups,
  round(100*coalesce(reviewed_import,0)/nullif(imports,0),1) as import_to_review_pct,
  round(100*coalesce(shared_review,0)/nullif(reviews,0),1) as review_to_share_pct,
  round(100*coalesce(converted_import,0)/nullif(imports,0),1) as import_to_signup_pct
from counts order by day desc;
