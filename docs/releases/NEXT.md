---
title:
---

<!-- Kind: New | Improved | Fixed. Area: Statistics | Admin | Players | Community | Design | Access. -->

- **Improved** (Access) Sign-in is with Google only: the league keeps no passwords. The admin writes the Google address of a player in the player form, and the player signs in with it; a one-day link stays for those whose address is unknown. The admin can reset the Google account of a person. [S8.19](../backlog/E08-security-privacy/S8.19.md)
- **Improved** (Admin) One season for the whole admin, chosen in the menu ("All games" is now "Season games"): the counters, the lists, the ribbon and the dashboard follow it. A saved game shows up in the lists at once, and the games are sorted by the date of the game.
- **Improved** (Admin) Missing games: a page and a badge in the menu count the past Saturdays without a game, from the first season of the league (2011); a date opens the wizard on that day.
- **Improved** (Admin) The ribbon of the season is cut by months and shows a state by an icon: your turn, waits for others, to finish.
- **Improved** (Players) A position has a role (goalkeeper, defender, midfielder, forward) and a direction inside it (left-back, centre-back, striker and more), with an icon and a full name in the hint; the draft can be narrowed to a direction. The forward is now `FWD`. [S10.88](../backlog/E10-product-features/S10.88.md)
- **Improved** (Statistics) Football terms everywhere: assists (was passes), foot goals, own goals and dual players (was transfers). Points and ratings do not change. [S10.87](../backlog/E10-product-features/S10.87.md)
- **Improved** (Admin) The admin pages are wider (1280 px). The statistics table of the wizard has labelled columns (Foot, Head, Penalty, Assists, Own goal, MVP), clearer goal icons, a quieter background and positions in one column of equal width.
- **Improved** (Admin) The goal order lists who still has assists to place.
- **Improved** (Design) One set of icons for goals, assists, penalties, own goals, MVP, captain, dual players and positions: the same drawing everywhere. [S10.26](../backlog/E10-product-features/S10.26.md)
- **Improved** (Admin) The position of a player in a game is picked from a list with icons, codes and names, with the keyboard or large buttons on a phone. [S10.28](../backlog/E10-product-features/S10.28.md)
- **Improved** (Admin) The classic game form tells why a game cannot be saved yet right under the buttons, has a Cancel button that warns about unsaved changes, and icon buttons show a hint. [S10.16](../backlog/E10-product-features/S10.16.md)
- **Improved** (Admin) Captains are picked from a searchable list with the recent captains first; the draft hides players who have not played for six months until asked. [S10.84](../backlog/E10-product-features/S10.84.md)
- **Improved** (Admin) The match wizard takes the link, a note on each team and the story of the game on its first step. [S10.81](../backlog/E10-product-features/S10.81.md)
- **Improved** (Admin) Games are created and edited only in the match wizard: the classic form is gone and its old links open the wizard. A game can be deleted from the wizard (it can be restored), the teams can swap their squads, a player can play for both teams (dual), a link with a date opens a new game on that Saturday, the fields are locked while another admin edits the game, and the review lists what blocks saving.
- **Improved** (Admin) The statistics of the wizard count each number with − and +, show the points of each action and the number of each player; "Save and close" is a large button and "No game this week" stands apart.
- **Improved** (Admin) The goal order places the totals of the statistics: a list of goals to place, three choices per goal (team, scorer, assists), the score before and after each goal; an unfinished order is kept in the wizard and saved once complete; a live scorer mode adds each goal as it happens, or the order can be skipped.
- **Improved** (Admin) The review of the wizard says what each check found with a button to fix it, lists the MVPs (the leaders by goals and assists by themselves) and what publishing changes.
- **Fixed** (Admin) The wizard counts a header as 2 in the score, as everywhere else; "Save and close" of a new game now closes the wizard.
- **Improved** (Admin) The story of the game stays at hand on the steps from captains to the goal order: a floating panel that moves freely (with the pointer or the arrows), grows from the top left or the bottom right corner and keeps the notes while the teams, the statistics and the order are filled.
- **Fixed** (Admin) A game saved in the wizard with statistics becomes a draft and appears on the publish page; before, it stayed new and could not be confirmed.
- **Improved** (Admin) At least one of the two confirming people did not fill the game: two people who both filled it cannot publish it alone, and the page says why.
- **Improved** (Admin) The calendar of a new game crosses out the Saturdays that already have a game; a new game opens on the next free Saturday.
- **Improved** (Admin) The MVP list of the review says which MVPs came by themselves ("automatic") and which were ticked by hand; a moderator opens a draft for review on the game page.
- **Improved** (Admin) The wizard goes step by step: the draft opens once both captains are chosen, the statistics once the squads are drafted, the goal order and the review once the statistics are filled; a skipped week goes from the date straight to the review.
- **Improved** (Admin) One MVP is ticked by hand; a leader by goals or assists is MVP by himself and his box is closed.
- **Improved** (Admin) On the publish page a game you confirmed is marked in yellow with a check, and a game ready for your confirmation draws attention with a running border (a still dashed one when reduced motion is on).
- **Improved** (Admin) Games is a group in the menu: New game, All games (the season picked from a list as a ribbon of its Saturdays: played, being filled, waiting for your confirmation, skipped and planned; a Saturday opens its game, an empty one offers to fill it), Games on review is one page with a filter: All, My pending (drafts you created) and To confirm (drafts of other people that you have not confirmed), each with a counter; the menu counter shows what waits for you. A game remembers who created it. [S10.89](../backlog/E10-product-features/S10.89.md)
- **Improved** (Admin) A game says who confirmed it by name, and the menu pages have icons.
- **Added** (Admin) Users and access: an admin blocks an account with a reason and unblocks it; a blocked person is signed out at once, cannot sign in or change anything, and the list marks and filters blocked accounts. [S8.21](../backlog/E08-security-privacy/S8.21.md)
