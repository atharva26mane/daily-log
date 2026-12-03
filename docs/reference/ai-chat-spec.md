# AI chat page: measured spec (reference: ai-chat-reference.webp, 1179 x 2650 px = 393 CSS px at 3x; screen area 393 x 852, footer bar below y 852 ignored)

| Element | Measured (CSS px) |
|---|---|
| Background | peach-to-pink horizontal gradient `#F5D8B7 > #F5DCDB > #F5D9E9` (left > middle > right), strongest at y 383, fading to base `#F6F3F9` (top) / `#F4F5F9` (bottom). Bell-shaped fade, about 0.85 at +/-117, 0.54 at +/-217, 0.35 at +/-283 |
| Close X | circle 44, right 16, top 59.3, fill `#FEF6FF`, shadow about `0 7 28 rgba(56,28,68,.17)`, glyph Lucide x 24 px stroke 2, ink `#1B121B` |
| Mascot (orb) | x 143-249 (106 wide), y about 146-232, centred at x 196.5 |
| Date | "Wed, Sep 2", Inter 14 / 400, `#5A5152`, centred, cap top 263.3, baseline about 273.5 |
| Heading | "How are you feeling, Max?", Inter 22 / 600, `#1A1613`, letter-spacing 0, ink 293.3-315, width 281 |
| Cards | row top 645.5, height 60, card 1 left 16, width 260, gap 10, card 2 starts 286 and is cut off. Fill about `#FFF7FE` (white at about 90%), radius 18, shadow about `0 6 22 rgba(56,28,68,.10)` |
| Card content | illustration about 35 x 35 at x 34, text starts x 80. Title Inter 15 / 600, letter-spacing -0.3, `#1E1B1C`, baseline 671.7. Subtitle Inter 14 / 400, `#7D797A`, baseline about 689.7 |
| Input box | left 16, right 16 (361 wide), top 717.7, height 88, radius 24, fill about `#FBF8FD`, shadow about `0 5 20 rgba(30,30,50,.095)`. Gap card to input 12. Bottom gap to screen edge 46.3 |
| Placeholder | Inter 16 / 400, ink starts x 32.7, rows 736-750.7, colour about `#BBB8BC` |
| Mic | Lucide mic, about 19 px, ink x 306.7-318.7, y 772.7-790, `#7A777C` |
| Send | circle 32, x 337-369, y 766-798 (8 px from right and bottom), fill `#212325`, white Lucide arrow-up |
| Font | Inter (reference is SF Pro; Inter at these sizes matches widths within 1-2 px) |

Notes: the reference is 393 wide, not 1146/382. Estimates that differed: X 44 (not 43) and top 59 (not 57); date 14 (not 15); cards top 645.5 / 60 high / 260 wide (not 628 / 58 / 253); subtitle 14 (not 13); input top 717.7 / 88 high / radius 24 (not 698 / 86 / 28); card radius 18; send circle 32 (not 31).
