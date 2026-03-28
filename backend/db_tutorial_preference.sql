-- Persist tutorial completion state per user.
-- Run in Supabase SQL editor.

alter table public.user_preferences
  add column if not exists tutorial_completed boolean not null default false;
