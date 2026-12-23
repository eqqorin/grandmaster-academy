-- Add covering indexes for growing relational tables, without changing records or privileges.
-- The singleton tables (event117, pin112, academy_shorts.publisher) do not
-- benefit meaningfully; the recipient-unique welcome_messages key already
-- identifies one row. Leave them alone rather than adding redundant indexes.
set local lock_timeout = '2s';
set local statement_timeout = '15s';
create index if not exists banners_player149 on academy.banners (player);
create index if not exists challenge_progress_puzzle149 on academy.challenge_progress (puzzle);
create index if not exists cup_games_team149 on academy.cup_games (team);
create index if not exists duel_runs113_player149 on academy.duel_runs113 (player);
create index if not exists fair_reports126_reporter149 on academy.fair_reports126 (reporter);
create index if not exists guests117_player149 on academy.guests117 (player);
create index if not exists laurels_player149 on academy.laurels (player);
create index if not exists study141_review_player149 on academy.study141_review (player);
create index if not exists typing113_recipient_sender149 on academy.typing113 (recipient,sender);
create index if not exists welcome_messages111_sender_recipient149 on academy.welcome_messages111 (sender,recipient);
