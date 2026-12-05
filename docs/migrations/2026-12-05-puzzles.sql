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
  ('p-mate-1hoyskw', 'mate', 1, 700, '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-1mcq93i', 'mate', 1, 707, '1k6/8/1K6/1Q6/8/8/8/8 w - - 0 1', '["b5e8"]'::jsonb, true),
  ('p-mate-0wdu4ig', 'mate', 1, 711, '8/8/8/8/2R3R1/k1K5/8/8 w - - 0 1', '["c4a4"]'::jsonb, true),
  ('p-mate-1lt0n5x', 'mate', 1, 728, '8/8/8/3R4/2K5/k7/4R3/8 w - - 0 1', '["d5a5"]'::jsonb, true),
  ('p-tactic-0qhp5pc', 'tactic', 1, 731, '1k6/8/6K1/8/3R1n2/8/8/8 w - - 0 1', '["d4f4"]'::jsonb, true),
  ('p-mate-08i6r7m', 'mate', 1, 742, '8/8/8/8/8/6R1/8/5K1k w - - 0 1', '["g3h3"]'::jsonb, true),
  ('p-mate-03u9tq5', 'mate', 1, 747, '8/8/8/8/7K/8/3Q4/Bk6 w - - 0 1', '["d2b2"]'::jsonb, true),
  ('p-tactic-0hufo9u', 'tactic', 1, 746, 'K7/8/8/6Q1/7q/2k5/8/8 w - - 0 1', '["g5h4"]'::jsonb, true),
  ('p-mate-169dbq8', 'mate', 1, 765, '3k4/7Q/1K1N4/8/8/8/8/8 w - - 0 1', '["h7c7"]'::jsonb, true),
  ('p-tactic-0eab38t', 'tactic', 1, 765, '8/8/K7/4k3/6B1/5q2/8/8 w - - 0 1', '["g4f3"]'::jsonb, true),
  ('p-tactic-0lh803e', 'tactic', 1, 774, '5n1R/8/6K1/8/8/8/2k5/8 w - - 0 1', '["h8f8"]'::jsonb, true),
  ('p-tactic-1qa0kv9', 'tactic', 1, 791, '7k/8/7r/8/3K2N1/8/8/8 w - - 0 1', '["g4h6"]'::jsonb, true),
  ('p-tactic-1ub1uun', 'tactic', 1, 782, '3r4/3K4/k7/8/8/2R5/8/8 w - - 0 1', '["d7d8"]'::jsonb, true),
  ('p-tactic-0mej6q1', 'tactic', 1, 791, '2k5/8/3K4/3N4/8/4r3/8/8 w - - 0 1', '["d5e3"]'::jsonb, true),
  ('p-tactic-0ajmn82', 'tactic', 1, 801, '8/6r1/8/4B3/6K1/8/5k2/8 w - - 0 1', '["e5g7"]'::jsonb, true),
  ('p-mate-09t56qt', 'mate', 1, 806, '2k5/8/2K5/3Q3B/8/8/8/8 w - - 0 1', '["d5g8"]'::jsonb, true),
  ('p-mate-09mud90', 'mate', 1, 827, '8/8/7Q/8/8/K3N3/8/1k6 w - - 0 1', '["h6h1"]'::jsonb, true),
  ('p-mate-0zvhz92', 'mate', 1, 834, '8/8/1R6/5K1k/8/8/5R2/8 w - - 0 1', '["f2h2"]'::jsonb, true),
  ('p-tactic-11u4t48', 'tactic', 1, 843, '8/1K6/8/2r3R1/8/8/k7/8 w - - 0 1', '["g5c5"]'::jsonb, true),
  ('p-mate-0e37wmu', 'mate', 1, 844, '8/8/1Q6/8/5K1k/8/8/8 w - - 0 1', '["b6h6"]'::jsonb, true),
  ('p-mate-11q43pz', 'mate', 1, 841, '7B/8/2K1k3/8/8/8/8/Q7 w - - 0 1', '["a1f6"]'::jsonb, true),
  ('p-tactic-0rrmgqj', 'tactic', 1, 858, 'R2n4/8/2k5/8/8/8/3K4/8 w - - 0 1', '["a8d8"]'::jsonb, true),
  ('p-tactic-1mlzuur', 'tactic', 1, 865, '4k3/8/K7/5Rr1/8/8/8/8 w - - 0 1', '["f5g5"]'::jsonb, true),
  ('p-tactic-0afinux', 'tactic', 1, 862, '8/8/8/8/8/2N1K3/5q2/7k w - - 0 1', '["e3f2"]'::jsonb, true),
  ('p-tactic-0a22fxo', 'tactic', 1, 881, '2n5/6K1/2R5/5k2/8/8/8/8 w - - 0 1', '["c6c8"]'::jsonb, true),
  ('p-tactic-10q4r9s', 'tactic', 1, 887, '8/8/P1N5/8/3Kr3/8/8/6k1 w - - 0 1', '["d4e4"]'::jsonb, true),
  ('p-mate-013at1s', 'mate', 2, 901, '8/8/8/5n2/8/k5P1/2K5/1Q6 w - - 0 1', '["b1b3"]'::jsonb, true),
  ('p-tactic-0nqhrrl', 'tactic', 1, 893, '2rKN3/8/8/8/6k1/8/8/8 w - - 0 1', '["d8c8"]'::jsonb, true),
  ('p-tactic-0h6qpv7', 'tactic', 2, 914, '8/8/1Qr5/5p2/1K6/8/8/4k3 w - - 0 1', '["b6c6"]'::jsonb, true),
  ('p-mate-146b2zh', 'mate', 2, 918, '7N/5Q2/7k/8/5K2/8/8/8 w - - 0 1', '["f7g6"]'::jsonb, true),
  ('p-tactic-0o4x313', 'tactic', 2, 916, '8/3K4/5k2/8/N7/2r5/8/8 w - - 0 1', '["a4c3"]'::jsonb, true),
  ('p-tactic-0zwg6ha', 'tactic', 2, 937, '8/6Q1/2K5/6q1/k7/8/8/8 w - - 0 1', '["g7g5"]'::jsonb, true),
  ('p-tactic-1g6vvi6', 'tactic', 2, 935, '8/8/2Q3q1/8/8/3K4/8/3k4 w - - 0 1', '["c6g6"]'::jsonb, true),
  ('p-tactic-1kbnst9', 'tactic', 2, 951, '8/3K4/2q5/8/8/6Q1/3P4/1k6 w - - 0 1', '["d7c6"]'::jsonb, true),
  ('p-mate-0fmskx3', 'mate', 2, 945, '8/3B4/8/8/7k/1K3Q2/8/8 w - - 0 1', '["f3g4"]'::jsonb, true),
  ('p-mate-1ytw1yv', 'mate', 2, 969, '5KR1/8/8/8/8/8/3R4/k7 w - - 0 1', '["g8g1"]'::jsonb, true),
  ('p-tactic-05oxzhp', 'tactic', 2, 962, '8/8/6R1/4q3/1K2R3/8/8/7k w - - 0 1', '["e4e5"]'::jsonb, true),
  ('p-mate-05o28j1', 'mate', 2, 972, '8/1K6/8/kp6/8/8/8/2Q5 w - - 0 1', '["c1a3"]'::jsonb, true),
  ('p-tactic-0t1enyp', 'tactic', 2, 986, '8/8/8/5Q2/3p4/K7/5r1k/8 w - - 0 1', '["f5f2"]'::jsonb, true),
  ('p-tactic-0xtpxua', 'tactic', 2, 993, '8/8/5K2/4P3/8/7q/6B1/k7 w - - 0 1', '["g2h3"]'::jsonb, true),
  ('p-mate-0igv1u3', 'mate', 2, 991, '8/3R4/8/8/1R6/8/k4K2/8 w - - 0 1', '["d7a7"]'::jsonb, true),
  ('p-mate-1feyfmo', 'mate', 2, 1004, '7k/3Q4/4N3/7K/8/8/8/8 w - - 0 1', '["d7g7"]'::jsonb, true),
  ('p-mate-1rpa19g', 'mate', 2, 1016, '1k6/8/2K5/8/8/8/8/4Q1B1 w - - 0 1', '["e1e8"]'::jsonb, true),
  ('p-tactic-1j5eo7i', 'tactic', 2, 1010, '8/k7/8/8/3Kq3/7N/8/8 w - - 0 1', '["d4e4"]'::jsonb, true),
  ('p-tactic-0cjd8tu', 'tactic', 2, 1018, '8/1r5Q/8/8/8/2K2k2/p7/8 w - - 0 1', '["h7b7"]'::jsonb, true),
  ('p-mate-0yhn0wn', 'mate', 2, 1037, '4B3/1K6/8/p7/1p6/8/5Q2/7k w - - 0 1', '["e8c6"]'::jsonb, true),
  ('p-endgame-0lqdi7p', 'endgame', 2, 1032, '8/7P/3K4/8/8/3k4/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-0bfu0ap', 'endgame', 2, 1045, '1k1K4/7P/8/8/8/8/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-1j1umj1', 'endgame', 2, 1066, '3K4/7P/8/8/8/6k1/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-0qd4nhb', 'endgame', 2, 1054, '8/P3K3/8/4k3/8/8/8/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-endgame-0v2i4v5', 'endgame', 2, 1078, '8/3P4/8/8/8/k7/7K/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-0ppr82v', 'endgame', 2, 1072, '8/2P5/1K6/8/8/1k6/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-1ye1fib', 'endgame', 2, 1083, '8/1P6/8/5k2/8/1K6/8/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-1q48hi9', 'endgame', 2, 1093, '3K4/7P/8/8/2k5/8/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-1f1t1fb', 'endgame', 2, 1108, '8/7P/8/8/8/8/8/1k5K w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-1kx6sb3', 'endgame', 2, 1117, '4k3/2P5/8/8/1K6/8/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-0bo5lur', 'endgame', 2, 1106, '8/2P5/8/4k3/8/5K2/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-1r41ls9', 'endgame', 2, 1131, '7k/1P6/8/8/8/8/2K5/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-1kmx47z', 'endgame', 2, 1135, '8/3P4/8/8/8/3k2K1/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-0699xt3', 'endgame', 2, 1137, '8/3P4/8/8/1k6/6K1/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-1va12tn', 'endgame', 2, 1144, '8/4P3/8/8/2k1K3/8/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-endgame-054z9cn', 'endgame', 2, 1147, '8/P7/8/3k4/8/6K1/8/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-endgame-1gkxn7z', 'endgame', 3, 1153, '8/1k2KP2/8/8/8/8/8/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-0w1z6yf', 'endgame', 3, 1160, '8/6P1/8/8/8/8/4k3/1K6 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-mate-12m916m', 'mate', 3, 1176, '5k1K/8/8/8/6B1/8/3Q4/8 w - - 0 1', '["d2d6","f8f7","g4h5"]'::jsonb, true),
  ('p-mate-1pvfj5j', 'mate', 3, 1179, '8/5K2/8/2N5/7k/8/8/6Q1 w - - 0 1', '["c5e4","h4h5","g1g5"]'::jsonb, true),
  ('p-mate-030rnos', 'mate', 3, 1188, '2R4R/8/3K4/8/8/8/8/3k4 w - - 0 1', '["h8h2","d1e1","c8c1"]'::jsonb, true),
  ('p-mate-17grp6r', 'mate', 3, 1203, '4k3/8/1R6/8/8/8/8/2K2R2 w - - 0 1', '["b6b7","e8d8","f1f8"]'::jsonb, true),
  ('p-mate-1bp4lrz', 'mate', 3, 1198, '2k5/4R2K/8/8/8/8/8/4R3 w - - 0 1', '["e1d1","c8b8","d1d8"]'::jsonb, true),
  ('p-mate-1ohhgo5', 'mate', 3, 1204, '7k/5Q2/8/8/1K6/8/4B3/8 w - - 0 1', '["f7f8","h8h7","e2d3"]'::jsonb, true),
  ('p-endgame-15mmfci', 'endgame', 3, 1220, '4K3/6P1/8/8/8/2p5/8/1k6 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-mate-1jpluhg', 'mate', 3, 1237, '1k4B1/8/8/Q3K3/8/8/8/8 w - - 0 1', '["a5b6","b8c8","g8e6"]'::jsonb, true),
  ('p-endgame-1g0omza', 'endgame', 3, 1234, '8/5P2/8/1k6/8/4pK2/8/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-134toji', 'endgame', 3, 1250, '8/1PK5/8/8/8/8/7p/4k3 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-0vnpeiu', 'endgame', 3, 1243, '8/7P/8/1K6/8/pk6/8/8 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-10su16s', 'endgame', 3, 1250, '8/3P4/3K4/8/8/2k4p/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-0rsy9oy', 'endgame', 3, 1255, '8/2P5/8/8/6k1/3K2p1/8/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-mate-0o8tl0d', 'mate', 3, 1263, '3k4/8/8/8/6R1/2R5/6K1/8 w - - 0 1', '["g4g7","d8e8","c3c8"]'::jsonb, true),
  ('p-endgame-0lafcxq', 'endgame', 3, 1271, '8/5P2/8/8/1K6/6p1/6k1/8 w - - 0 1', '["f7f8q"]'::jsonb, true),
  ('p-endgame-0weyjja', 'endgame', 3, 1284, '5K2/3P4/2k5/8/8/8/6p1/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-0k2oqey', 'endgame', 3, 1284, '8/7P/8/8/8/K3p3/8/7k w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-mate-1g33i9u', 'mate', 3, 1296, '8/8/8/1Q6/R7/7k/3K4/8 w - - 0 1', '["b5g5","h3h2","a4h4"]'::jsonb, true),
  ('p-endgame-01flxuw', 'endgame', 3, 1318, '8/P7/8/8/8/5K2/k4p2/8 w - - 0 1', '["a7a8q"]'::jsonb, true),
  ('p-endgame-0b3hohs', 'endgame', 3, 1320, '7k/3P4/3K4/8/8/8/2p5/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-1ew6ffg', 'endgame', 3, 1327, 'k7/4P3/8/8/7K/5p2/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-mate-0xf145b', 'mate', 3, 1329, 'R7/5R2/2K5/8/1k6/8/8/8 w - - 0 1', '["f7f3","b4c4","a8a4"]'::jsonb, true),
  ('p-endgame-11ifndi', 'endgame', 3, 1343, '8/1P1k4/8/8/5K2/8/5p2/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-mate-0ucrc1a', 'mate', 3, 1343, '8/8/2R5/k7/8/3Q4/5K2/8 w - - 0 1', '["d3b1","a5a4","c6a6"]'::jsonb, true),
  ('p-endgame-177bu9e', 'endgame', 4, 1354, '5K2/6P1/7k/8/8/1p6/8/8 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-02pyv1w', 'endgame', 4, 1354, '8/4K1P1/8/k7/8/7p/8/8 w - - 0 1', '["g7g8q"]'::jsonb, true),
  ('p-endgame-1sj1pr0', 'endgame', 4, 1368, '8/2P5/8/8/6K1/8/1k5p/8 w - - 0 1', '["c7c8q"]'::jsonb, true),
  ('p-endgame-1m9049g', 'endgame', 4, 1369, '8/4P3/8/8/8/K4kp1/8/8 w - - 0 1', '["e7e8q"]'::jsonb, true),
  ('p-mate-02ggju4', 'mate', 4, 1386, '8/8/8/8/7k/2R5/4R3/2K5 w - - 0 1', '["e2g2","h4h5","c3h3"]'::jsonb, true),
  ('p-endgame-1c0o1s0', 'endgame', 4, 1390, '8/1k1P4/8/8/8/K7/2p5/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-0ig6xsc', 'endgame', 4, 1404, '8/3P4/8/5K2/8/k3p3/8/8 w - - 0 1', '["d7d8q"]'::jsonb, true),
  ('p-endgame-07n0fx0', 'endgame', 4, 1407, '1K6/7P/8/8/8/1p6/8/3k4 w - - 0 1', '["h7h8q"]'::jsonb, true),
  ('p-endgame-1jmanze', 'endgame', 4, 1404, '8/1P6/K7/8/4k3/2p5/8/8 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-endgame-0der6hy', 'endgame', 4, 1415, '8/1P6/1K6/8/8/8/4p3/3k4 w - - 0 1', '["b7b8q"]'::jsonb, true),
  ('p-tactic-1txd0d3', 'tactic', 4, 1424, 'k4b1R/2K5/8/8/1n6/8/8/8 w - - 0 1', '["h8f8"]'::jsonb, true),
  ('p-tactic-1mpwy9n', 'tactic', 4, 1444, '7q/8/3K2R1/8/6b1/8/2B5/6k1 w - - 0 1', '["g6g4"]'::jsonb, true),
  ('p-tactic-1ldois9', 'tactic', 4, 1441, '4b3/8/8/8/7K/1k1n1R2/8/8 w - - 0 1', '["f3d3"]'::jsonb, true),
  ('p-tactic-0tvh71s', 'tactic', 4, 1443, '7k/8/3K4/7r/8/7Q/8/n7 w - - 0 1', '["h3h5"]'::jsonb, true),
  ('p-tactic-0yqo0be', 'tactic', 4, 1457, '4r3/8/4K1Q1/5n2/4k3/8/8/8 w - - 0 1', '["g6e8"]'::jsonb, true),
  ('p-tactic-0xzwhyw', 'tactic', 4, 1459, '8/7Q/8/8/4n3/K7/5r2/1k6 w - - 0 1', '["h7e4"]'::jsonb, true),
  ('p-tactic-1fwjjt3', 'tactic', 4, 1478, '4K2Q/8/8/4b3/8/B1k5/2n5/8 w - - 0 1', '["h8e5"]'::jsonb, true),
  ('p-tactic-1sq8ueq', 'tactic', 4, 1484, '2K5/8/8/1Rr4k/8/8/n2Q4/8 w - - 0 1', '["b5c5"]'::jsonb, true),
  ('p-tactic-1am5eki', 'tactic', 4, 1496, '8/2K5/8/2k2r1R/b7/8/6P1/8 w - - 0 1', '["h5f5"]'::jsonb, true),
  ('p-tactic-1dnwlge', 'tactic', 4, 1494, '5n2/8/R1r2k2/8/8/5K2/6B1/8 w - - 0 1', '["a6c6"]'::jsonb, true),
  ('p-tactic-0173dzq', 'tactic', 4, 1504, 'RK6/8/7n/8/8/8/8/2k1rQ2 w - - 0 1', '["f1e1"]'::jsonb, true),
  ('p-tactic-1q8sd5c', 'tactic', 4, 1503, '8/8/8/1KN5/8/2q5/3k4/8 w - - 0 1', '["c5e4","d2d3","e4c3"]'::jsonb, true),
  ('p-defense-0b6plxj', 'defense', 4, 1508, '8/8/2b5/3q4/6k1/8/8/2R3K1 w - - 0 1', '["c1c2"]'::jsonb, true),
  ('p-defense-0n03v3b', 'defense', 4, 1523, '3q4/5k1K/8/8/8/3R4/8/3b4 w - - 0 1', '["d3d8"]'::jsonb, true),
  ('p-tactic-1pjvq4s', 'tactic', 4, 1539, '8/8/8/8/N7/3K4/q7/3k4 w - - 0 1', '["a4c3","d1e1","c3a2"]'::jsonb, true),
  ('p-defense-0g0za3o', 'defense', 4, 1533, '1b6/8/8/3q4/8/7K/8/2N2k2 w - - 0 1', '["h3g4"]'::jsonb, true),
  ('p-defense-16qq4n4', 'defense', 4, 1544, '2R5/8/7b/7q/8/4K3/8/4k3 w - - 0 1', '["e3d4"]'::jsonb, true),
  ('p-defense-1k6d1gu', 'defense', 4, 1560, '8/8/3B4/1q6/n7/8/1K3k2/8 w - - 0 1', '["b2a3"]'::jsonb, true),
  ('p-defense-1mkncov', 'defense', 4, 1564, '8/6r1/7K/8/8/2R5/6P1/2q3k1 w - - 0 1', '["c3c1"]'::jsonb, true),
  ('p-defense-0uq1vf4', 'defense', 4, 1571, 'B4k2/8/8/8/n7/8/K5q1/8 w - - 0 1', '["a8g2"]'::jsonb, true),
  ('p-defense-1s14vhg', 'defense', 4, 1567, '2B5/8/5n2/3Kq3/8/8/8/1k6 w - - 0 1', '["d5c6"]'::jsonb, true),
  ('p-attack-0nt3dvs', 'attack', 4, 1577, '1Q6/6k1/r7/8/8/8/1K6/8 w - - 0 1', '["b8b7","g7f8","b7a6"]'::jsonb, true),
  ('p-tactic-1airjsz', 'tactic', 4, 1597, '8/3r4/8/8/8/3k1NK1/8/8 w - - 0 1', '["f3e5","d3d4","e5d7"]'::jsonb, true),
  ('p-defense-14h32o7', 'defense', 4, 1598, '8/4N3/8/b7/5k2/6q1/4K3/8 w - - 0 1', '["e7d5"]'::jsonb, true),
  ('p-attack-0408bvm', 'attack', 4, 1596, '8/2Q5/6k1/8/8/8/4K3/1b6 w - - 0 1', '["c7b6","g6f7","b6b1"]'::jsonb, true),
  ('p-defense-0r8vtrk', 'defense', 5, 1606, '8/1P2k3/8/5R2/7K/8/3q4/6r1 w - - 0 1', '["b7b8b"]'::jsonb, true),
  ('p-defense-1j54tbn', 'defense', 5, 1623, '3q4/8/3K4/8/1b6/7R/8/3k4 w - - 0 1', '["d6e6"]'::jsonb, true),
  ('p-defense-0fzyzv8', 'defense', 5, 1622, '2q5/8/3rK2k/8/2P5/1R6/8/8 w - - 0 1', '["e6e7"]'::jsonb, true),
  ('p-attack-0lmkdta', 'attack', 5, 1627, '3k4/b7/8/4K3/8/8/8/4Q3 w - - 0 1', '["e1a5","d8e8","a5a7"]'::jsonb, true),
  ('p-defense-1d35tzc', 'defense', 5, 1651, '1K6/8/b7/5N2/1k6/8/6q1/8 w - - 0 1', '["b8c7"]'::jsonb, true),
  ('p-defense-03szbcr', 'defense', 5, 1644, '8/8/8/K1q5/1P1R4/8/1k6/1r6 w - - 0 1', '["b4c5"]'::jsonb, true),
  ('p-defense-04e0ecq', 'defense', 5, 1651, '7b/8/3R4/8/8/8/K2q1k2/8 w - - 0 1', '["d6d2"]'::jsonb, true),
  ('p-attack-0hnl5h0', 'attack', 5, 1661, '8/3K4/8/1R6/8/4k2n/8/8 w - - 0 1', '["b5b3","e3d4","b3h3"]'::jsonb, true),
  ('p-tactic-1s8rzsf', 'tactic', 5, 1676, '8/3p4/2k3b1/8/8/5N2/8/7K w - - 0 1', '["f3e5","c6b7","e5g6"]'::jsonb, true),
  ('p-attack-0bkigid', 'attack', 5, 1677, '8/2k5/8/2K5/6b1/2Q5/8/8 w - - 0 1', '["c3g3","c7c8","g3g4"]'::jsonb, true),
  ('p-defense-0w8wtmy', 'defense', 5, 1693, '7k/4n3/8/5K2/8/6B1/8/1q6 w - - 0 1', '["f5e6"]'::jsonb, true),
  ('p-attack-0o5slfc', 'attack', 5, 1695, '8/8/5K2/8/1Q6/1p3n2/2k5/8 w - - 0 1', '["b4e4","c2c3","e4f3"]'::jsonb, true),
  ('p-attack-0zxe1qo', 'attack', 5, 1707, '8/7Q/8/8/1K4b1/8/8/k7 w - - 0 1', '["h7g7","a1a2","g7g4"]'::jsonb, true),
  ('p-defense-1d1fml0', 'defense', 5, 1702, '8/1q6/8/2K3n1/8/2k5/8/5B2 w - - 0 1', '["c5d6"]'::jsonb, true),
  ('p-defense-1f9bgnu', 'defense', 5, 1720, '8/5n2/3K2q1/1k6/8/4B3/8/8 w - - 0 1', '["d6c7"]'::jsonb, true),
  ('p-defense-0nchngh', 'defense', 5, 1720, '8/7q/8/8/1k1K4/3b4/8/5N2 w - - 0 1', '["f1d2"]'::jsonb, true),
  ('p-defense-1tkjpci', 'defense', 5, 1725, '4K3/7q/8/6P1/r6R/4k3/8/8 w - - 0 1', '["h4h7"]'::jsonb, true),
  ('p-attack-0erf1e4', 'attack', 5, 1749, '8/8/8/n5p1/8/3k4/6Q1/1K6 w - - 0 1', '["g2d5","d3e3","d5a5"]'::jsonb, true),
  ('p-defense-1iqn3ty', 'defense', 5, 1748, '8/5qk1/3P4/K6R/8/8/1r6/8 w - - 0 1', '["h5g5"]'::jsonb, true),
  ('p-attack-12sdoe1', 'attack', 5, 1760, '1K2n3/8/8/p7/8/8/5Q2/7k w - - 0 1', '["f2e1","h1g2","e1e8"]'::jsonb, true),
  ('p-attack-0jamqtc', 'attack', 5, 1770, '4K3/8/8/8/7Q/b7/8/6k1 w - - 0 1', '["h4g3","g1h1","g3a3"]'::jsonb, true),
  ('p-attack-0nzypkh', 'attack', 5, 1776, '8/6N1/6K1/1Q6/8/2r5/7k/8 w - - 0 1', '["b5b2","c3c2","b2c2"]'::jsonb, true),
  ('p-attack-0int4z3', 'attack', 5, 1768, '8/8/2k5/7Q/8/6K1/8/1r6 w - - 0 1', '["h5g6","c6b7","g6b1"]'::jsonb, true),
  ('p-attack-1rizvc6', 'attack', 5, 1790, '8/8/3Q4/8/8/8/1k6/5b1K w - - 0 1', '["d6f6","b2a3","f6f1"]'::jsonb, true),
  ('p-attack-1iwo8xd', 'attack', 5, 1787, 'b7/3Q4/8/8/8/2k5/8/2K5 w - - 0 1', '["d7c8","a8c6","c8c6"]'::jsonb, true),
  ('p-defense-07d3q1f', 'defense', 5, 1802, '8/8/2K1r3/8/2k5/8/4Pq2/7R w - - 0 1', '["c6b7"]'::jsonb, true),
  ('p-attack-0orakop', 'attack', 5, 1799, '5k2/8/8/8/7b/8/4K1Q1/8 w - - 0 1', '["g2f2","f8g8","f2h4"]'::jsonb, true),
  ('p-attack-006zim2', 'attack', 5, 1823, '7K/8/8/8/7Q/8/3k4/r7 w - - 0 1', '["h4d4","d2e2","d4a1"]'::jsonb, true),
  ('p-defense-1rgaeiq', 'defense', 5, 1826, '6K1/8/5k2/3P4/8/3q4/3R4/2r5 w - - 0 1', '["d2d3"]'::jsonb, true),
  ('p-defense-0iqi7sr', 'defense', 5, 1818, '3q3k/5P2/8/6R1/8/8/r7/5K2 w - - 0 1', '["g5e5"]'::jsonb, true),
  ('p-attack-0s3jsg5', 'attack', 5, 1833, '3R4/K7/8/8/8/8/5kq1/8 w - - 0 1', '["d8d2","f2f3","d2g2"]'::jsonb, true),
  ('p-defense-0mnou3e', 'defense', 5, 1836, '8/7q/3R4/8/8/4k2r/1P6/4K3 w - - 0 1', '["d6e6"]'::jsonb, true),
  ('p-attack-0mft07n', 'attack', 5, 1850, '4k3/8/R7/5K2/8/4q3/8/8 w - - 0 1', '["a6e6","e8f8","e6e3"]'::jsonb, true),
  ('p-attack-145ak3l', 'attack', 5, 1849, '1Q6/1K6/8/8/b7/4k3/8/8 w - - 0 1', '["b8a7","e3e4","a7a4"]'::jsonb, true),
  ('p-attack-0uy638j', 'attack', 5, 1858, '8/7K/8/r7/3Q4/5k2/8/8 w - - 0 1', '["d4c3","f3e4","c3a5"]'::jsonb, true),
  ('p-attack-0kir8yv', 'attack', 5, 1863, '8/b4k2/8/8/6K1/8/8/2Q5 w - - 0 1', '["c1c7","f7e8","c7a7"]'::jsonb, true),
  ('p-attack-10oru7j', 'attack', 5, 1874, '8/8/n3p2K/8/8/8/6k1/3Q4 w - - 0 1', '["d1e2","g2g3","e2a6"]'::jsonb, true)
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
