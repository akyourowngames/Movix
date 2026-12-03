-- CineHindi plan catalog v2: Free tier replaces the ₹99 plan, annual pricing.
-- Everyone can watch every title; plans sell features only (devices, quality,
-- downloads, watch-party capacity, cosmetic perks). No ads anywhere.
-- Run in the Supabase SQL editor, or with `supabase db push`.

alter table public.plans
  add column if not exists annual_price_inr integer not null default 0;

-- The ₹99 tier is retired: its replacement is free.
update public.plans set is_active = false where id = 'pocket';

insert into public.plans
  (id, name, name_hi, price_inr, annual_price_inr, duration_days, tagline, tagline_hi, features, sort_order, is_active)
values
  ('free', 'Free', 'फ्री', 0, 0, 30,
   'Watch everything, one screen', 'सब कुछ देखें, एक स्क्रीन',
   '["All titles","1 device","720p quality","Watch party: join only"]'::jsonb, 10, true),
  ('family', 'Family', 'फैमिली', 499, 4999, 30,
   'Four screens, 1080p', 'चार स्क्रीन, 1080p',
   '["All titles","4 devices","1080p quality","25 downloads/day","Host watch parties (up to 10)","1 streak freeze/month"]'::jsonb, 20, true),
  ('ultra', 'Ultra', 'अल्ट्रा', 999, 9999, 30,
   'Six screens, best quality', 'छह स्क्रीन, बेस्ट क्वालिटी',
   '["All titles","6 devices","Best available quality","Unlimited downloads","Host watch parties (up to 25)","Priority servers","3 streak freezes/month","Gold frame + Ultra badge","Early access to new features"]'::jsonb, 30, true)
on conflict (id) do update set
  name = excluded.name,
  name_hi = excluded.name_hi,
  price_inr = excluded.price_inr,
  annual_price_inr = excluded.annual_price_inr,
  duration_days = excluded.duration_days,
  tagline = excluded.tagline,
  tagline_hi = excluded.tagline_hi,
  features = excluded.features,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

notify pgrst, 'reload schema';
