# Guess It! UI redesign

## What made the old interface feel like an admin page

The original landing page was a list of account and room controls. The classic room put settings, the canvas and chat into three similarly styled boxes; the drawing area had no clear visual priority. The team mode used repeated rounded panels for the lobby, score and game controls. Pale blue and yellow surfaces, small labels, and a shared page layout made the host, drawer, guesser and projector views feel too similar.

## Design system

- **Type:** Jua for the Korean game logo, large prompts and scores; Noto Sans KR with DM Sans for controls, supporting text and numbers.
- **Color:** ink `#172a35`, cream `#fff8e9`, coral `#f36b4d`, yellow `#ffd64e`, mint `#49c9a6`. Each team receives one accent color; text remains on high contrast ink or paper surfaces.
- **Shape:** paper edges, drawing strokes, stamps and flags. Borders and offset shadows mark actions and the main canvas; utility information uses lines and open space.
- **Motion:** buttons compress on press; players enter with a short pop; score changes bounce; the first three seconds, last ten seconds and final podium receive the larger effects. `prefers-reduced-motion` shortens these effects.
- **Hierarchy:** one focal point per screen: logo on entry, team lanes in lobby, canvas during play, clock and rank on projector, podium in results.

The original Whiteboard, Firebase subscriptions, callable operations and game calculations remain the data and interaction layer. Responsive layouts target phone, tablet, desktop and 1920×1080 projection; visual browser confirmation remains necessary before treating those viewports as verified.
