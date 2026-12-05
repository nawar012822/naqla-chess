-- NAQLA Chess: puzzles, attempts, progress and the daily challenge.
--
-- Additive only. It creates new tables and functions and changes nothing that already exists,
-- so it is safe while the older frontend is still the deployed one.
--
-- Rules kept here:
--   * the puzzle catalogue lives in the database so the difficulty rating of a position is not
--     something the browser can choose;
--   * the browser never writes a rating: record_puzzle_attempt() is security definer, reads the
--     catalogue rating itself and returns the new number;
--   * every user row is owner-only through row level security, and no policy lets a client insert
--     an attempt or a rating directly;
--   * the catalogue has no policies at all: it is read only inside the function.

-- ---------------------------------------------------------------------------
-- puzzles: the catalogue, generated from src/content/puzzles.ts by scripts/puzzle-seed.mjs
-- ---------------------------------------------------------------------------
create table if not exists public.puzzles (
  id text primary key,
  theme text not null check (theme in ('tactic', 'mate', 'attack', 'defense', 'endgame')),
  level smallint not null check (level between 1 and 5),
  rating integer not null check (rating between 400 and 2400),
  fen text not null,
  line jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.puzzles enable row level security;

insert into public.puzzles (id, theme, level, rating, fen, line, active) values
  ('p-tac-hang-01', 'tactic', 1, 700, 'r3k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', '["b5c6"]'::jsonb, true),
  ('p-tac-hang-02', 'tactic', 1, 750, '4k3/8/8/8/3q4/4P3/8/4K3 w - - 0 1', '["e3d4"]'::jsonb, true),
  ('p-fork-r-02', 'tactic', 1, 800, '8/2r1k3/8/8/8/2N5/8/6K1 w - - 0 1', '["c3d5","e7e8","d5c7"]'::jsonb, true),
  ('p-fork-q-01', 'tactic', 1, 800, '2q1k3/6pp/8/5N2/8/8/8/4K3 w - - 0 1', '["f5d6","e8d8","d6c8"]'::jsonb, true),
  ('p-defense-03', 'defense', 1, 750, '4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', '["h2h3"]'::jsonb, true),
  ('p-mate-backrank-01', 'mate', 1, 700, '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-queen-01', 'mate', 1, 750, '7k/7p/5KQ1/8/8/8/8/8 w - - 0 1', '["g6g7"]'::jsonb, true),
  ('p-endgame-key-01', 'endgame', 1, 800, '6k1/8/5K2/4P3/8/8/8/8 w - - 0 1', '["e5e6","g8f8","e6e7","f8g8","e7e8q"]'::jsonb, true),
  ('p-fork-r-01', 'tactic', 2, 1000, '4k3/8/8/1q3N2/8/8/8/4K3 w - - 0 1', '["f5d6","e8d8","d6b5"]'::jsonb, true),
  ('p-pin-01', 'tactic', 2, 1000, '3qk3/8/5n2/4P1B1/8/8/8/6K1 w - - 0 1', '["e5f6"]'::jsonb, true),
  ('p-skewer-01', 'tactic', 2, 1050, '8/6q1/5k2/8/8/B7/8/7K w - - 0 1', '["a3b2","f6g6","b2g7"]'::jsonb, true),
  ('p-fork-n-01', 'tactic', 2, 1000, '2q3k1/5p1p/6N1/8/8/8/8/6K1 w - - 0 1', '["g6e7","g8f8","e7c8"]'::jsonb, true),
  ('p-fork-p-01', 'tactic', 2, 950, '6k1/pp6/3n1n2/8/4P3/8/8/6K1 w - - 0 1', '["e4e5","d6b5","e5f6"]'::jsonb, true),
  ('p-mate-qd8-01', 'mate', 2, 900, '6k1/5ppp/8/8/8/8/8/3Q2K1 w - - 0 1', '["d1d8"]'::jsonb, true),
  ('p-mate-rook-kh8', 'mate', 2, 900, '7k/6pp/8/8/8/8/8/R5K1 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-bishop-01', 'mate', 2, 950, '7k/6pp/6Q1/8/8/8/8/B5K1 w - - 0 1', '["g6g7"]'::jsonb, true),
  ('p-defense-01', 'defense', 2, 1100, '4r1k1/5ppp/8/8/8/2N5/5PPP/6K1 w - - 0 1', '["h2h3"]'::jsonb, true),
  ('p-endgame-promote-01', 'endgame', 2, 950, '3k4/8/3KP3/8/8/8/8/8 w - - 0 1', '["e6e7","d8c8","e7e8q"]'::jsonb, true),
  ('p-pin-q-01', 'tactic', 3, 1300, '4k3/4q3/2n5/3N4/8/8/8/4R1K1 w - - 0 1', '["d5e7","c6e7"]'::jsonb, true),
  ('p-mate-smother-01', 'mate', 3, 1200, '6rk/6pp/8/4N3/8/8/8/4K3 w - - 0 1', '["e5f7"]'::jsonb, true),
  ('p-mate-sac-01', 'mate', 3, 1300, '6k1/5ppp/8/3b4/4Q3/8/8/R5K1 w - - 0 1', '["a1a8","d5a8","e4a8"]'::jsonb, true),
  ('p-attack-disc-01', 'attack', 3, 1250, '3q1k2/8/8/8/3N4/8/8/3R2K1 w - - 0 1', '["d4e6","f8e7","d1d8"]'::jsonb, true),
  ('p-attack-sac-01', 'attack', 3, 1250, '3qk3/5ppp/8/8/2B5/8/8/3Q2K1 w - - 0 1', '["c4f7","e8f7","d1d8"]'::jsonb, true),
  ('p-defense-02', 'defense', 3, 1250, '6k1/8/2bR4/8/8/7q/5PPP/6K1 w - - 0 1', '["d6c6"]'::jsonb, true),
  ('p-endgame-race-01', 'endgame', 3, 1150, '6k1/8/8/P6p/8/8/8/6K1 w - - 0 1', '["a5a6","h5h4","a6a7","h4h3","a7a8q"]'::jsonb, true),
  ('p-mate-smother-sac', 'mate', 4, 1400, '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', '["b3g8","f8g8","h6f7"]'::jsonb, true),
  ('p-endgame-break-01', 'endgame', 4, 1500, '7k/pp6/8/PPP5/8/8/8/7K w - - 0 1', '["b5b6","a7b6","c5c6","b7c6","a5a6","h8h7","a6a7"]'::jsonb, true),
  ('p-endgame-race-02', 'endgame', 5, 1620, '8/7k/P7/8/8/7p/8/5K2 w - - 0 1', '["a6a7","h3h2","a7a8q","h2h1q","a8h1"]'::jsonb, true),
  ('p-mate-001', 'mate', 1, 704, '8/8/8/8/8/6R1/8/5K1k w - - 0 1', '["g3h3"]'::jsonb, true),
  ('p-mate-002', 'mate', 1, 704, '8/8/1Q6/8/5K1k/8/8/8 w - - 0 1', '["b6h6"]'::jsonb, true),
  ('p-mate-003', 'mate', 1, 711, '1k6/8/1K6/1Q6/8/8/8/8 w - - 0 1', '["b5e8"]'::jsonb, true),
  ('p-mate-004', 'mate', 1, 736, '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-005', 'mate', 1, 736, '3k4/7Q/1K1N4/8/8/8/8/8 w - - 0 1', '["h7c7"]'::jsonb, true),
  ('p-tactic-006', 'tactic', 1, 749, '5n1R/8/6K1/8/8/8/2k5/8 w - - 0 1', '["h8f8"]'::jsonb, true),
  ('p-mate-007', 'mate', 1, 761, '2k5/8/2K5/3Q3B/8/8/8/8 w - - 0 1', '["d5g8"]'::jsonb, true),
  ('p-tactic-008', 'tactic', 1, 768, 'K7/8/8/6Q1/7q/2k5/8/8 w - - 0 1', '["g5h4"]'::jsonb, true),
  ('p-tactic-009', 'tactic', 1, 761, '3r4/3K4/k7/8/8/2R5/8/8 w - - 0 1', '["d7d8"]'::jsonb, true),
  ('p-mate-010', 'mate', 1, 785, '5KR1/8/8/8/8/8/3R4/k7 w - - 0 1', '["g8g1"]'::jsonb, true),
  ('p-mate-011', 'mate', 1, 783, '1k6/8/2K5/8/8/8/8/4Q1B1 w - - 0 1', '["e1e8"]'::jsonb, true),
  ('p-tactic-012', 'tactic', 1, 799, '8/8/2Q3q1/8/8/3K4/8/3k4 w - - 0 1', '["c6g6"]'::jsonb, true),
  ('p-mate-013', 'mate', 1, 798, '8/3R4/8/8/1R6/8/k4K2/8 w - - 0 1', '["d7a7"]'::jsonb, true),
  ('p-tactic-014', 'tactic', 1, 822, '2n5/6K1/2R5/5k2/8/8/8/8 w - - 0 1', '["c6c8"]'::jsonb, true),
  ('p-tactic-015', 'tactic', 1, 827, '8/8/8/5Q2/3p4/K7/5r1k/8 w - - 0 1', '["f5f2"]'::jsonb, true),
  ('p-tactic-016', 'tactic', 1, 820, '8/8/K7/4k3/6B1/5q2/8/8 w - - 0 1', '["g4f3"]'::jsonb, true),
  ('p-mate-017', 'mate', 1, 836, '7k/3Q4/4N3/7K/8/8/8/8 w - - 0 1', '["d7g7"]'::jsonb, true),
  ('p-tactic-018', 'tactic', 1, 841, '8/1K6/8/2r3R1/8/8/k7/8 w - - 0 1', '["g5c5"]'::jsonb, true),
  ('p-mate-019', 'mate', 1, 856, '8/3B4/8/8/7k/1K3Q2/8/8 w - - 0 1', '["f3g4"]'::jsonb, true),
  ('p-mate-020', 'mate', 1, 856, '8/8/1R6/5K1k/8/8/5R2/8 w - - 0 1', '["f2h2"]'::jsonb, true),
  ('p-tactic-021', 'tactic', 1, 867, '8/6Q1/2K5/6q1/k7/8/8/8 w - - 0 1', '["g7g5"]'::jsonb, true),
  ('p-tactic-022', 'tactic', 1, 873, '8/6r1/8/4B3/6K1/8/5k2/8 w - - 0 1', '["e5g7"]'::jsonb, true),
  ('p-mate-023', 'mate', 1, 885, '8/8/8/8/7K/8/3Q4/Bk6 w - - 0 1', '["d2b2"]'::jsonb, true),
  ('p-tactic-024', 'tactic', 2, 900, '1k6/8/6K1/8/3R1n2/8/8/8 w - - 0 1', '["d4f4"]'::jsonb, true),
  ('p-tactic-025', 'tactic', 2, 911, '7k/8/7r/8/3K2N1/8/8/8 w - - 0 1', '["g4h6"]'::jsonb, true),
  ('p-mate-026', 'mate', 2, 924, '8/8/8/3R4/2K5/k7/4R3/8 w - - 0 1', '["d5a5"]'::jsonb, true),
  ('p-tactic-027', 'tactic', 2, 925, '8/8/1Qr5/5p2/1K6/8/8/4k3 w - - 0 1', '["b6c6"]'::jsonb, true),
  ('p-tactic-028', 'tactic', 2, 941, '8/8/P1N5/8/3Kr3/8/8/6k1 w - - 0 1', '["d4e4"]'::jsonb, true),
  ('p-tactic-029', 'tactic', 2, 935, '4k3/8/K7/5Rr1/8/8/8/8 w - - 0 1', '["f5g5"]'::jsonb, true),
  ('p-mate-030', 'mate', 2, 950, '8/8/7Q/8/8/K3N3/8/1k6 w - - 0 1', '["h6h1"]'::jsonb, true),
  ('p-tactic-031', 'tactic', 2, 969, 'R2n4/8/2k5/8/8/8/3K4/8 w - - 0 1', '["a8d8"]'::jsonb, true),
  ('p-tactic-032', 'tactic', 2, 971, '8/8/8/8/8/2N1K3/5q2/7k w - - 0 1', '["e3f2"]'::jsonb, true),
  ('p-tactic-033', 'tactic', 2, 968, '8/k7/8/8/3Kq3/7N/8/8 w - - 0 1', '["d4e4"]'::jsonb, true),
  ('p-tactic-034', 'tactic', 2, 984, '8/8/5K2/4P3/8/7q/6B1/k7 w - - 0 1', '["g2h3"]'::jsonb, true),
  ('p-tactic-035', 'tactic', 2, 987, '2rKN3/8/8/8/6k1/8/8/8 w - - 0 1', '["d8c8"]'::jsonb, true),
  ('p-mate-036', 'mate', 2, 1003, '4B3/1K6/8/p7/1p6/8/5Q2/7k w - - 0 1', '["e8c6"]'::jsonb, true),
  ('p-tactic-037', 'tactic', 2, 1005, '8/3K4/5k2/8/N7/2r5/8/8 w - - 0 1', '["a4c3"]'::jsonb, true),
  ('p-mate-038', 'mate', 2, 1027, '8/8/8/5n2/8/k5P1/2K5/1Q6 w - - 0 1', '["b1b3"]'::jsonb, true),
  ('p-tactic-039', 'tactic', 2, 1026, '8/1r5Q/8/8/8/2K2k2/p7/8 w - - 0 1', '["h7b7"]'::jsonb, true),
  ('p-mate-040', 'mate', 2, 1047, '7B/8/2K1k3/8/8/8/8/Q7 w - - 0 1', '["a1f6"]'::jsonb, true),
  ('p-mate-041', 'mate', 2, 1038, '7N/5Q2/7k/8/5K2/8/8/8 w - - 0 1', '["f7g6"]'::jsonb, true),
  ('p-tactic-042', 'tactic', 2, 1056, '2k5/8/3K4/3N4/8/4r3/8/8 w - - 0 1', '["d5e3"]'::jsonb, true),
  ('p-mate-043', 'mate', 2, 1073, '8/8/8/8/2R3R1/k1K5/8/8 w - - 0 1', '["c4a4"]'::jsonb, true),
  ('p-mate-044', 'mate', 2, 1069, '8/1K6/8/kp6/8/8/8/2Q5 w - - 0 1', '["c1a3"]'::jsonb, true),
  ('p-tactic-045', 'tactic', 2, 1090, '8/3K4/2q5/8/8/6Q1/3P4/1k6 w - - 0 1', '["d7c6"]'::jsonb, true),
  ('p-tactic-046', 'tactic', 2, 1091, '8/8/6R1/4q3/1K2R3/8/8/7k w - - 0 1', '["e4e5"]'::jsonb, true),
  ('p-endgame-047', 'endgame', 2, 1090, '8/1k2KP2/8/8/8/8/8/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-048', 'endgame', 2, 1114, '8/1P6/8/5k2/8/1K6/8/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-049', 'endgame', 2, 1113, '8/P7/8/3k4/8/6K1/8/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-endgame-050', 'endgame', 2, 1121, '3K4/7P/8/8/2k5/8/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-051', 'endgame', 2, 1134, '8/4P3/8/8/2k1K3/8/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-endgame-052', 'endgame', 3, 1152, '8/6P1/8/8/8/8/4k3/1K6 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-053', 'endgame', 2, 1148, '1k1K4/7P/8/8/8/8/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-054', 'endgame', 3, 1164, '8/3P4/8/8/8/3k2K1/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-055', 'endgame', 3, 1170, '8/7P/3K4/8/8/3k4/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-056', 'endgame', 3, 1181, '8/3P4/8/8/1k6/6K1/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-057', 'endgame', 3, 1179, '7k/1P6/8/8/8/8/2K5/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-058', 'endgame', 3, 1199, '3K4/7P/8/8/8/6k1/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-059', 'endgame', 3, 1196, '8/7P/8/8/8/8/8/1k5K w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-060', 'endgame', 3, 1216, '4k3/2P5/8/8/1K6/8/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-061', 'endgame', 3, 1219, '8/3P4/8/8/8/k7/7K/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-062', 'endgame', 3, 1220, '8/P3K3/8/4k3/8/8/8/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-endgame-063', 'endgame', 3, 1231, '8/2P5/8/4k3/8/5K2/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-064', 'endgame', 3, 1255, '8/2P5/1K6/8/8/1k6/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-065', 'endgame', 3, 1255, '5K2/3P4/2k5/8/8/8/6p1/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-066', 'endgame', 3, 1255, '8/1P1k4/8/8/5K2/8/5p2/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-067', 'endgame', 3, 1275, '8/7P/8/1K6/8/pk6/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-068', 'endgame', 3, 1282, '8/5P2/8/8/1K6/6p1/6k1/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-069', 'endgame', 3, 1291, '8/1k1P4/8/8/8/K7/2p5/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-070', 'endgame', 3, 1305, '8/3P4/3K4/8/8/2k4p/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-071', 'endgame', 3, 1314, 'k7/4P3/8/8/7K/5p2/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-endgame-072', 'endgame', 3, 1313, '8/3P4/8/5K2/8/k3p3/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-073', 'endgame', 3, 1318, '8/1PK5/8/8/8/8/7p/4k3 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-074', 'endgame', 3, 1330, '4K3/6P1/8/8/8/2p5/8/1k6 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-075', 'endgame', 4, 1350, '5K2/6P1/7k/8/8/1p6/8/8 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-076', 'endgame', 4, 1361, '7k/3P4/3K4/8/8/8/2p5/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-077', 'endgame', 4, 1358, '8/7P/8/8/8/K3p3/8/7k w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-078', 'endgame', 4, 1371, '8/1P6/1K6/8/8/8/4p3/3k4 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-079', 'endgame', 4, 1382, '8/4P3/8/8/8/K4kp1/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-endgame-080', 'endgame', 4, 1387, '1K6/7P/8/8/8/1p6/8/3k4 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-081', 'endgame', 4, 1387, '8/1P6/K7/8/4k3/2p5/8/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-082', 'endgame', 4, 1396, '8/4K1P1/8/k7/8/7p/8/8 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-083', 'endgame', 4, 1408, '8/5P2/8/1k6/8/4pK2/8/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-084', 'endgame', 4, 1425, '8/2P5/8/8/6k1/3K2p1/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-085', 'endgame', 4, 1429, '8/2P5/8/8/6K1/8/1k5p/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-086', 'endgame', 4, 1445, '8/P7/8/8/8/5K2/k4p2/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-tactic-087', 'tactic', 4, 1445, '8/8/8/1KN5/8/2q5/3k4/8 w - - 0 1', '["c5e4","d2d3","e4c3"]'::jsonb, true),
  ('p-tactic-088', 'tactic', 4, 1447, '8/3r4/8/8/8/3k1NK1/8/8 w - - 0 1', '["f3e5","d3d4","e5d7"]'::jsonb, true),
  ('p-defense-089', 'defense', 4, 1461, '8/7q/8/8/1k1K4/3b4/8/5N2 w - - 0 1', '["f1d2"]'::jsonb, true),
  ('p-defense-090', 'defense', 4, 1476, '7k/4n3/8/5K2/8/6B1/8/1q6 w - - 0 1', '["f5e6"]'::jsonb, true),
  ('p-defense-091', 'defense', 4, 1472, 'B4k2/8/8/8/n7/8/K5q1/8 w - - 0 1', '["a8g2"]'::jsonb, true),
  ('p-defense-092', 'defense', 4, 1494, '3q4/5k1K/8/8/8/3R4/8/3b4 w - - 0 1', '["d3d8"]'::jsonb, true),
  ('p-tactic-093', 'tactic', 4, 1490, '8/3p4/2k3b1/8/8/5N2/8/7K w - - 0 1', '["f3e5","c6b7","e5g6"]'::jsonb, true),
  ('p-defense-094', 'defense', 4, 1508, '8/4N3/8/b7/5k2/6q1/4K3/8 w - - 0 1', '["e7d5"]'::jsonb, true),
  ('p-defense-095', 'defense', 4, 1507, '7b/8/3R4/8/8/8/K2q1k2/8 w - - 0 1', '["d6d2"]'::jsonb, true),
  ('p-defense-096', 'defense', 4, 1519, '8/6r1/7K/8/8/2R5/6P1/2q3k1 w - - 0 1', '["c3c1"]'::jsonb, true),
  ('p-defense-097', 'defense', 4, 1530, '2B5/8/5n2/3Kq3/8/8/8/1k6 w - - 0 1', '["d5c6"]'::jsonb, true),
  ('p-defense-098', 'defense', 4, 1541, '8/5qk1/3P4/K6R/8/8/1r6/8 w - - 0 1', '["h5g5"]'::jsonb, true),
  ('p-defense-099', 'defense', 4, 1557, '3q4/8/3K4/8/1b6/7R/8/3k4 w - - 0 1', '["d6e6"]'::jsonb, true),
  ('p-defense-100', 'defense', 4, 1560, '3q3k/5P2/8/6R1/8/8/r7/5K2 w - - 0 1', '["g5e5"]'::jsonb, true),
  ('p-defense-101', 'defense', 4, 1566, '2q5/8/3rK2k/8/2P5/1R6/8/8 w - - 0 1', '["e6e7"]'::jsonb, true),
  ('p-defense-102', 'defense', 4, 1566, '8/5n2/3K2q1/1k6/8/4B3/8/8 w - - 0 1', '["d6c7"]'::jsonb, true),
  ('p-defense-103', 'defense', 4, 1579, '8/8/3B4/1q6/n7/8/1K3k2/8 w - - 0 1', '["b2a3"]'::jsonb, true),
  ('p-defense-104', 'defense', 5, 1601, '2R5/8/7b/7q/8/4K3/8/4k3 w - - 0 1', '["e3d4"]'::jsonb, true),
  ('p-tactic-105', 'tactic', 5, 1609, '8/8/8/8/N7/3K4/q7/3k4 w - - 0 1', '["a4c3","d1e1","c3a2"]'::jsonb, true),
  ('p-attack-106', 'attack', 5, 1614, '8/b4k2/8/8/6K1/8/8/2Q5 w - - 0 1', '["c1c7","f7e8","c7a7"]'::jsonb, true),
  ('p-defense-107', 'defense', 5, 1619, '4K3/7q/8/6P1/r6R/4k3/8/8 w - - 0 1', '["h4h7"]'::jsonb, true),
  ('p-attack-108', 'attack', 5, 1626, '8/2k5/8/2K5/6b1/2Q5/8/8 w - - 0 1', '["c3g3","c7c8","g3g4"]'::jsonb, true),
  ('p-defense-109', 'defense', 5, 1645, '8/8/2b5/3q4/6k1/8/8/2R3K1 w - - 0 1', '["c1c2"]'::jsonb, true),
  ('p-defense-110', 'defense', 5, 1646, '8/1q6/8/2K3n1/8/2k5/8/5B2 w - - 0 1', '["c5d6"]'::jsonb, true),
  ('p-attack-111', 'attack', 5, 1661, '7K/8/8/8/7Q/8/3k4/r7 w - - 0 1', '["h4d4","d2e2","d4a1"]'::jsonb, true),
  ('p-attack-112', 'attack', 5, 1655, '1Q6/6k1/r7/8/8/8/1K6/8 w - - 0 1', '["b8b7","g7f8","b7a6"]'::jsonb, true),
  ('p-attack-113', 'attack', 5, 1671, '1Q6/1K6/8/8/b7/4k3/8/8 w - - 0 1', '["b8a7","e3e4","a7a4"]'::jsonb, true),
  ('p-attack-114', 'attack', 5, 1675, 'b7/3Q4/8/8/8/2k5/8/2K5 w - - 0 1', '["d7c8","a8c6","c8c6"]'::jsonb, true),
  ('p-defense-115', 'defense', 5, 1686, '1K6/8/b7/5N2/1k6/8/6q1/8 w - - 0 1', '["b8c7"]'::jsonb, true),
  ('p-attack-116', 'attack', 5, 1700, '8/7K/8/r7/3Q4/5k2/8/8 w - - 0 1', '["d4c3","f3e4","c3a5"]'::jsonb, true),
  ('p-attack-117', 'attack', 5, 1702, '5k2/8/8/8/7b/8/4K1Q1/8 w - - 0 1', '["g2f2","f8g8","f2h4"]'::jsonb, true),
  ('p-defense-118', 'defense', 5, 1712, '6K1/8/5k2/3P4/8/3q4/3R4/2r5 w - - 0 1', '["d2d3"]'::jsonb, true),
  ('p-defense-119', 'defense', 5, 1733, '8/8/8/K1q5/1P1R4/8/1k6/1r6 w - - 0 1', '["b4c5"]'::jsonb, true),
  ('p-defense-120', 'defense', 5, 1737, '1b6/8/8/3q4/8/7K/8/2N2k2 w - - 0 1', '["h3g4"]'::jsonb, true),
  ('p-attack-121', 'attack', 5, 1733, '8/8/8/n5p1/8/3k4/6Q1/1K6 w - - 0 1', '["g2d5","d3e3","d5a5"]'::jsonb, true),
  ('p-defense-122', 'defense', 5, 1742, '8/8/2K1r3/8/2k5/8/4Pq2/7R w - - 0 1', '["c6b7"]'::jsonb, true),
  ('p-attack-123', 'attack', 5, 1756, '8/3K4/8/1R6/8/4k2n/8/8 w - - 0 1', '["b5b3","e3d4","b3h3"]'::jsonb, true),
  ('p-defense-124', 'defense', 5, 1772, '8/1P2k3/8/5R2/7K/8/3q4/6r1 w - - 0 1', '["b7b8b"]'::jsonb, true),
  ('p-attack-125', 'attack', 5, 1785, '8/8/n3p2K/8/8/8/6k1/3Q4 w - - 0 1', '["d1e2","g2g3","e2a6"]'::jsonb, true),
  ('p-attack-126', 'attack', 5, 1775, '8/8/2k5/7Q/8/6K1/8/1r6 w - - 0 1', '["h5g6","c6b7","g6b1"]'::jsonb, true),
  ('p-attack-127', 'attack', 5, 1785, '8/7Q/8/8/1K4b1/8/8/k7 w - - 0 1', '["h7g7","a1a2","g7g4"]'::jsonb, true),
  ('p-attack-128', 'attack', 5, 1806, '1K2n3/8/8/p7/8/8/5Q2/7k w - - 0 1', '["f2e1","h1g2","e1e8"]'::jsonb, true),
  ('p-defense-129', 'defense', 5, 1820, '8/7q/3R4/8/8/4k2r/1P6/4K3 w - - 0 1', '["d6e6"]'::jsonb, true),
  ('p-attack-130', 'attack', 5, 1814, '3R4/K7/8/8/8/8/5kq1/8 w - - 0 1', '["d8d2","f2f3","d2g2"]'::jsonb, true),
  ('p-attack-131', 'attack', 5, 1830, '8/6N1/6K1/1Q6/8/2r5/7k/8 w - - 0 1', '["b5b2","c3c2","b2c2"]'::jsonb, true),
  ('p-attack-132', 'attack', 5, 1834, '3k4/b7/8/4K3/8/8/8/4Q3 w - - 0 1', '["e1a5","d8e8","a5a7"]'::jsonb, true),
  ('p-attack-133', 'attack', 5, 1836, '4K3/8/8/8/7Q/b7/8/6k1 w - - 0 1', '["h4g3","g1h1","g3a3"]'::jsonb, true),
  ('p-attack-134', 'attack', 5, 1849, '8/8/3Q4/8/8/8/1k6/5b1K w - - 0 1', '["d6f6","b2a3","f6f1"]'::jsonb, true),
  ('p-attack-135', 'attack', 5, 1859, '8/2Q5/6k1/8/8/8/4K3/1b6 w - - 0 1', '["c7b6","g6f7","b6b1"]'::jsonb, true),
  ('p-attack-136', 'attack', 5, 1868, '4k3/8/R7/5K2/8/4q3/8/8 w - - 0 1', '["a6e6","e8f8","e6e3"]'::jsonb, true),
  ('p-attack-137', 'attack', 5, 1878, '8/8/5K2/8/1Q6/1p3n2/2k5/8 w - - 0 1', '["b4e4","c2c3","e4f3"]'::jsonb, true)
on conflict (id) do update set
  theme = excluded.theme,
  level = excluded.level,
  rating = excluded.rating,
  fen = excluded.fen,
  line = excluded.line,
  active = excluded.active;

-- ---------------------------------------------------------------------------
-- puzzle_attempts: one row per try, the record the rating is computed from
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  puzzle_id text not null references public.puzzles (id) on delete cascade,
  solved boolean not null,
  hints_used smallint not null default 0 check (hints_used between 0 and 2),
  rating_before integer not null,
  rating_after integer not null,
  created_at timestamptz not null default now()
);

create index if not exists puzzle_attempts_owner_created_idx
  on public.puzzle_attempts (owner_id, created_at desc);

alter table public.puzzle_attempts enable row level security;

drop policy if exists "puzzle attempts are visible to their owner" on public.puzzle_attempts;
create policy "puzzle attempts are visible to their owner"
  on public.puzzle_attempts for select
  using (auth.uid() = owner_id);

-- No insert, update or delete policy: attempts are written only by record_puzzle_attempt().

-- ---------------------------------------------------------------------------
-- puzzle_progress: one row per player, the current rating and the totals
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_progress (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  rating integer not null default 800 check (rating between 400 and 2400),
  attempts integer not null default 0 check (attempts >= 0),
  solved integer not null default 0 check (solved >= 0),
  hints_used integer not null default 0 check (hints_used >= 0),
  daily_days date[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.puzzle_progress enable row level security;

drop policy if exists "puzzle progress is visible to its owner" on public.puzzle_progress;
create policy "puzzle progress is visible to its owner"
  on public.puzzle_progress for select
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- daily_challenges: which puzzle was the puzzle of the day
-- ---------------------------------------------------------------------------
create table if not exists public.daily_challenges (
  day date primary key,
  puzzle_id text not null references public.puzzles (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.daily_challenges enable row level security;
-- No policies: written and read only inside record_puzzle_attempt().

-- ---------------------------------------------------------------------------
-- record_puzzle_attempt: the one place a puzzle result and a rating meet
-- ---------------------------------------------------------------------------
create or replace function public.record_puzzle_attempt(
  p_puzzle_id text,
  p_solved boolean,
  p_hints smallint default 0,
  p_day date default null
)
returns table (rating integer, delta integer, attempts integer, solved integer, daily_days date[])
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_puzzle_rating integer;
  v_rating integer;
  v_attempts integer;
  v_hints smallint := greatest(coalesce(p_hints, 0), 0);
  v_score numeric;
  v_expected numeric;
  v_k numeric;
  v_delta integer;
  v_new integer;
  v_day_puzzle text;
  v_days date[];
begin
  if v_owner is null then
    raise exception 'not-signed-in' using errcode = '28000';
  end if;

  select p.rating into v_puzzle_rating
    from public.puzzles p
   where p.id = p_puzzle_id and p.active;
  if v_puzzle_rating is null then
    raise exception 'unknown-puzzle' using errcode = '22023';
  end if;

  insert into public.puzzle_progress (owner_id) values (v_owner)
  on conflict (owner_id) do nothing;

  select p.rating, p.attempts, p.daily_days
    into v_rating, v_attempts, v_days
    from public.puzzle_progress p
   where p.owner_id = v_owner
     for update;

  -- A clean solve is a win, a solve that needed a hint is a draw, a failed try is a loss.
  v_score := case when not coalesce(p_solved, false) then 0 when v_hints > 0 then 0.5 else 1 end;
  v_k := case when v_attempts < 10 then 40 when v_attempts < 30 then 24 else 16 end;
  v_expected := 1.0 / (1.0 + power(10.0, (v_puzzle_rating - v_rating) / 400.0));
  v_delta := round(v_k * (v_score - v_expected));
  v_new := least(2400, greatest(400, v_rating + v_delta));
  v_delta := v_new - v_rating;

  if p_day is not null then
    insert into public.daily_challenges (day, puzzle_id) values (p_day, p_puzzle_id)
    on conflict (day) do nothing;
    select d.puzzle_id into v_day_puzzle from public.daily_challenges d where d.day = p_day;
    if v_day_puzzle = p_puzzle_id and coalesce(p_solved, false) and not (p_day = any (v_days)) then
      v_days := array_append(v_days, p_day);
    end if;
  end if;

  update public.puzzle_progress p
     set rating = v_new,
         attempts = p.attempts + 1,
         solved = p.solved + case when coalesce(p_solved, false) then 1 else 0 end,
         hints_used = p.hints_used + v_hints,
         daily_days = v_days,
         updated_at = now()
   where p.owner_id = v_owner;

  insert into public.puzzle_attempts (owner_id, puzzle_id, solved, hints_used, rating_before, rating_after)
  values (v_owner, p_puzzle_id, coalesce(p_solved, false), v_hints, v_rating, v_new);

  return query select v_new, v_delta, v_attempts + 1,
    (select p.solved from public.puzzle_progress p where p.owner_id = v_owner),
    v_days;
end;
$$;

revoke all on function public.record_puzzle_attempt(text, boolean, smallint, date) from public;
grant execute on function public.record_puzzle_attempt(text, boolean, smallint, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Grants: row level security decides which rows, these decide which verbs.
-- The browser may read its own progress and attempts; it may not write either table,
-- because every write goes through record_puzzle_attempt().
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on public.puzzle_progress to authenticated;
grant select on public.puzzle_attempts to authenticated;
