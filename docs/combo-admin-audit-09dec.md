# Combos in the staff dashboard: what was hard, and what changed (09 Dec 2026)

Checked against common UI and UX practice: one clear place to search, buttons that say what they do, work never lost, the state of things always visible, big enough buttons on a phone, and the most used things first.

## Side menu
1. Combos sat inside Products, mixed with stock and classifications. **Changed:** a Combos section of its own: All combos, New combo, Kinds of business, Combo limits (Super Admin only).

## Combos list
2. Two search boxes on screen: the top bar one searches CRM leads, and the combo search sat lower down, narrow, under the status buttons. **Changed:** the CRM box is hidden on combo screens; one wide combo search at the top of the list, with the filters and status buttons in the same box beside and under it.
3. Search covered name, link and kind of business, but not products, and nothing said how many matched. **Changed:** also finds a combo by a product in it; a line says "Showing 4 of 30 combos".
4. Leaving the list and coming back cleared the search and filters. **Changed:** they are kept in the address, so Back and a reload keep them.
5. Reload was only a small unlabelled arrow in the top bar, and nothing said when the list was last loaded. **Changed:** a "Reload list" button beside the search, with "Loaded at 21:40". Only the list reloads, not the site.
6. Offline: nothing said, and buttons failed with general errors. **Changed:** a note says you are offline and the list is as loaded at that time; the list reloads by itself when the connection returns.

## Editing a combo (tabs and steps)
7. **Work could be lost.** Reload put the saved copy back over unsaved changes without asking, and a dropped connection or closed tab lost them. **Changed:** unsaved changes are kept on this device as you type. Reload asks first when there are unsaved changes. Opening the combo again offers "Bring back my changes" or "Throw them away".
   While the "Bring back" question shows, the form waits for the answer, so the kept copy cannot be written over by accident. If someone else saved the combo after your copy was made, the first Save is refused with the store's message instead of quietly undoing their work.
8. Offline: Save just failed. **Changed:** a clear note while offline ("Your changes are kept on this device"); pressing Save offline saves by itself when the connection returns; when it returns with unsaved work, a "Save changes now" button shows. A combo opened while offline shows nothing to edit until it loads, then loads by itself when the connection returns. Pressing Save twice, or Ctrl+S twice, saves once.
9. "Not saved yet" was small grey text in the footer. **Changed:** a clear "Unsaved changes" mark in the header, and Ctrl+S (Cmd+S) saves.
10. The quantity box jumped to 1 when cleared, so typing 5 gave 15. **Changed:** it can be empty while typing and settles on leaving the box.
11. Remove product took the product and its replacements away with no way back. **Changed:** an "Undo" button on the message.
12. "Show advanced options" did not say what was inside. **Changed:** "Show banner words" (Basics) and "Show hiding and never discounted" (Offer).
13. The picture was at the very bottom of the Look tab, under all the colour controls, though every combo needs one. **Changed:** the picture comes first on that tab. The upload button says "Upload picture", and when unsaved changes block it, a "Save changes" button sits right there.
14. Small buttons (Change replacements, Remove swap) were under the size a thumb can hit on a phone. **Changed:** made bigger.

## Found while checking at phone and desktop width
15. On a desktop the wide list pushed the page past the screen edge, cutting off the right side. **Changed:** the page fits the screen; only the table scrolls sideways.
16. On a phone, product names in the Products tab were squeezed to one word per line with "Qty" on top of them. **Changed:** the name gets the full width; quantity and Remove go under it.
17. On a phone, the "kept on this device" note at the bottom was squeezed into a thin column. **Changed:** it gets its own line.

## Question for the owner
- The tab is still called "Look". Rename it "Picture and look"? The name lives in a file the customer combo pages session also changes, so it waits for your word.
