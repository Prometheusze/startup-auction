-- Startup Auction | E-Summit 2026 — Supabase PostgreSQL Schema
-- Run this script once in your Supabase SQL Editor.
-- All tables enable Row Level Security (RLS) with deny-all default policies for
-- anon/authenticated clients so unreleased questions, answer keys, and admin
-- credentials are accessible ONLY to the trusted @supabase/server backend using
-- SUPABASE_SECRET_KEY.

CREATE TABLE IF NOT EXISTS public.admin_credentials (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quizzes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.questions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_option_index INTEGER NOT NULL CHECK (correct_option_index BETWEEN 0 AND 3),
  explanation TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_questions_quiz_order
  ON public.questions(quiz_id, order_index);

CREATE TABLE IF NOT EXISTS public.sessions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  join_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('lobby', 'active', 'locked', 'revealed', 'leaderboard', 'ended')),
  current_question_index INTEGER NOT NULL DEFAULT -1,
  question_started_at BIGINT,
  question_ends_at BIGINT,
  created_at BIGINT NOT NULL,
  ended_at BIGINT
);

CREATE TABLE IF NOT EXISTS public.teams (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  captain_name TEXT NOT NULL DEFAULT '',
  total_score INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  answered_count INTEGER NOT NULL DEFAULT 0,
  total_response_ms BIGINT NOT NULL DEFAULT 0,
  last_delta INTEGER NOT NULL DEFAULT 0,
  prev_rank INTEGER,
  joined_at BIGINT NOT NULL,
  UNIQUE(session_id, name)
);

CREATE TABLE IF NOT EXISTS public.submissions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  option_index INTEGER NOT NULL CHECK (option_index BETWEEN 0 AND 3),
  is_correct BOOLEAN NOT NULL,
  points_awarded INTEGER NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  submitted_at BIGINT NOT NULL,
  UNIQUE(session_id, question_id, team_id)
);

-- Enable Row Level Security on every table (default-deny for direct client access)
ALTER TABLE public.admin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Restrict direct anon/authenticated table access and ensure trusted server role has full access
REVOKE ALL ON TABLE
  public.admin_credentials,
  public.quizzes,
  public.questions,
  public.sessions,
  public.teams,
  public.submissions
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;

GRANT ALL ON TABLE
  public.admin_credentials,
  public.quizzes,
  public.questions,
  public.sessions,
  public.teams,
  public.submissions
TO service_role;
