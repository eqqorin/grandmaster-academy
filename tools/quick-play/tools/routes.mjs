export const programs =
  '<section id="programs"><h2>Who are you learning with?</h2><div class="quickgrid">' +
  [
    [
      'Kids &amp; teens',
      'Take turns finding a check with a parent or coach. Explain what the king can do next.',
      '/families/',
    ],
    [
      'Adult learners',
      'Choose a decision from your last game. Compare two candidate moves before checking the engine.',
      '/game-review/',
    ],
    [
      'Competitive players',
      'Replay a loss, find a defense and then test the position under a clock.',
      '/advanced-chess-strategy/',
    ],
    [
      'Clubs &amp; coaches',
      'Give everyone the same position. Collect each line before comparing them as a group.',
      '/coaches/',
    ],
  ]
    .map(
      ([label, tip, url]) =>
        '<article><h3>' +
        label +
        '</h3><p>' +
        tip +
        '</p><a href="' +
        url +
        '">Explore lessons →</a></article>'
    )
    .join('') +
  '</div></section>'
export const roadmap =
  '<section id="roadmap"><h2>Your first 30 days</h2><ol class="quickgrid">' +
  [
    [
      'Days 1–5',
      'Learn each piece, legal checks, castling and promotion. Play a slow game on day five.',
      '/beginner-chess-lessons/',
    ],
    [
      'Days 6–10',
      'Before each move, scan for threats. Practice forks and undefended pieces for ten minutes daily.',
      '/lessons/knight-fork/',
    ],
    [
      'Days 11–15',
      'Develop both knights and bishops. Play one 10+0 game a day and mark where you first lost time.',
      '/study-room/opening-tempo/',
    ],
    [
      'Days 16–20',
      'Solve one mate each morning. Replay it from the defender’s side and name an escape.',
      '/lessons/back-rank/',
    ],
    [
      'Days 21–25',
      'Study opposition and pawn races. Set up an endgame and try it with each color.',
      '/study-room/opposition/',
    ],
    [
      'Days 26–30',
      'Review a loss, retry the turning point, play a rematch and record one habit to keep.',
      '/game-review/',
    ],
  ]
    .map(
      ([label, tip, url]) =>
        '<li><h3>' + label + '</h3><p>' + tip + '</p><a href="' + url + '">Practice →</a></li>'
    )
    .join('') +
  '</ol></section>'
export const about =
  '<section id="honors"><h2>Academy Honors</h2><div class="quickgrid">' +
  [
    ['First victory', 'Win your first rated game.'],
    ['Comeback Artist', 'Solve five puzzles you previously missed.'],
    ['Royal hunt', 'Win five rated games by checkmate.'],
    ['Dedicated Scholar', 'Master five course exercises.'],
    ['Endurance', 'Play ten rated games lasting at least 40 moves each.'],
    ['Century', 'Complete 100 rated games.'],
  ]
    .map(([name, rule]) => '<article><h3>' + name + '</h3><p>' + rule + '</p></article>')
    .join('') +
  '</div></section>' +
  '<section id="faq"><h2>Common questions</h2>' +
  [
    [
      'Who suggests my next exercise?',
      'My Coach uses patterns in your games to suggest practice. Try reviewing one missed tactic first.',
    ],
    [
      'How do I keep guest progress?',
      'After a game or daily mate, choose Save progress on this browser. Players 13 and older can finish signup to keep their games, casual ratings and Quick Play medals. Rated Honors are earned separately.',
    ],
    [
      'Why is GM Academy free?',
      'The Academy makes chess study available without ads or subscriptions. You can play without a credit card.',
    ],
    [
      'Do I need an account?',
      'Anyone can try Quick Play or the daily puzzle. Accounts and saved progress are available from age 13. Guest games have no chat.',
    ],
  ]
    .map(([q, a]) => '<details><summary>' + q + '</summary><p>' + a + '</p></details>')
    .join('') +
  '</section>'
export const routesCSS = `
:is(#honors,#faq,#roadmap,#programs.quickprograms,.quickpage) {max-width:1100px;margin:auto;padding:35px 5%;line-height:1.6}
:is(#honors,#faq,#roadmap,.quickpage) h2 {margin:0 0 1rem}
.quickgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));list-style:none;gap:16px;padding:0}
.quickgrid>*{border:1px solid currentColor;border-radius:14px;padding:18px}
.quickgrid h3{font-size:1.1rem;font-weight:700;margin:0 0 .4rem}
#faq summary{min-height:44px;display:list-item;cursor:pointer;padding:10px 0;font-weight:650}
#faq details{border-bottom:1px solid currentColor}
#faq details p{padding-bottom:1em}
.quickpage header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-bottom:3rem}
.quickpage h1 {font-size:clamp(40px,7vw,72px)}
.quickpage a:not(.brand){text-decoration:underline;text-underline-offset:4px}
`
