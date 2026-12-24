# Adaptive learning in My Coach

Stockfish and Game Review identify themes locally. The existing pgn-feedback Edge Function validates submitted analysis. Private plan sync restores the player's review history. My Coach sends one theme and a bounded practice rating to academy-recall only when the player opens Quick lesson. No PGN, name, free text or student identifier goes into the lesson request. No paid inference or ChatGPT subscription credentials are used.

The Edge Function forwards the user's bearer token to academy_recall258. The same RPC is the gateway fallback. It checks the session, derives the pupil from auth.uid(), and serializes submissions per pupil. The private gm.concepts258 bank contains three levels for eight themes. gm.recall258 keeps one row per pupil and card with attempts, correct answers, current streak, last answer and due time. Misses reset the streak and return in one day. Correct intervals are 2, 5, 12 and 30 days. A repeat before the due time cannot change the score. These are self-study results and do not affect competitive ratings.

Due questions come first. New questions favor the current review theme, then the closest available level. Starting levels change at 900 and 1600. After two responses the smoothed success estimate (hits + 1) / (tries + 2) can move the target up or down one level. A lower estimate breaks ties. Two consecutive correct responses count toward retention. The five daily puzzles and weekly trends retain their separate scoring.

## Authoring prompts for ChatGPT Pro

Use hypothetical positions or public chess knowledge. Never paste account or game records. Human review precedes publication.

1. “Write a two-choice chess decision for {theme} at {level}. Specify side to move and all facts required to decide. Ask one question. Give a unique correct answer, a plausible misconception and a two-sentence explanation with one action for the next game. Return theme, tier, prompt, options, solution (one-based), explanation.”
2. “Audit {card} as a skeptical chess teacher. Check legal replies, pins, checks, stalemate, ambiguous wording and exceptions. Identify a counterexample or explain why only one choice satisfies the question. Reject unverifiable positions.”
3. “For {theme} and {misconception}, create a transfer question testing the same idea with a different move order. Make the learner predict the opponent’s best defense. Avoid claiming the learner made a specific error.”

## Release and boundaries

Apply db/academy-records258.sql then db/academy-recall258.sql once in separate transactions with the Supabase migration runner. Both already ran on Academy. Synthetic assertions use a rolled-back subtransaction. Deploy supabase/functions/academy-recall/index.ts with JWT verification. Keep gm and gma_access outside exposed schemas. Approved adults need MFA and mutual acceptance. Preferences and sync payloads stay outside delegated reads. Admins have full record access through the staff view. RLS does not constrain elevated backend functions, which must check permissions independently. Storage and role assignment are separate. To pause Quick lesson hide the entry and revoke RPC execution from authenticated, preserving scores and RLS.
