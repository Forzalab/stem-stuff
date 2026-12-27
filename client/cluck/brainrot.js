/* brainrot.js: the brainrot corner (docs/design/FORMULA-CARD.md round 2, Tony's pick 1 "iOS PiP corner"). Sugar mode only, on questions
   with a saccharine layer, while a question is open. Two bare looping videos, muted (Subway on top, parkour under): no frame, no
   labels. – and ✕ are see-through overlays that show on hover, keyboard focus, or for 3 s after a tap. Drag it anywhere; it snaps
   to the nearest corner (kept per device). – stashes it into a 44x96 tab on its edge; ✕ hides it for the session. It starts
   stashed on short screens (< 700px tall) and with reduced motion (players paused). Until the first drag it never sits on an answer
   control: a corner that would cover one is skipped, and if all would, it stashes. A drop is the user's choice (the Scratchpad FAB
   rule): the dropped corner stays, covered or not (Tony, Oct 3: "i cannot drag the thing down"). At rest it is anchored with CSS
   left/right + top/bottom, so a bottom corner rides Firefox Android's sliding toolbar; transform is only for the drag and the snap. Hidden while the pad page, the keyboard or the code bar is up.
   app.js calls window.stemBrainrot.sync() after every question opens and on layout changes. Nothing loads until it first shows.
   Desktop / tablet side by side (html.side; Tony, Oct 4 picked "B: top of notes"): it docks as the first thing in the notes column,
   both players side by side, sticky, no drag, no corner math; – folds it into a "Show video" bar. Moving an iframe reloads it, so it is
   placed once and only moves when the layout crosses the breakpoint. A slow link gets none of it (slow() below).
   Docked, a label row heads the column, level with the question's "Question" label: a speech bubble + "Explain" (Tony, Oct 5, explain-column.html
   D1), and one quiet text link, "Show / Hide curated brainrot", that folds / unfolds the players (Tony, Oct 5: "no buttons, just a link";
   the – / ✕ overlays and the 36px "Show video" bar are gone there). Docked, all 5 videos sit in one box that scrolls sideways, sized so 3 and a half show (W135b, Tony Oct 31: "we can fit 3.5 visually, 5 total"); a fade at the edge with more to scroll is the cue ("with gradient fade as a scorll cue too").
   The players are 9:16 frames, side by side, capped at 40vh; a landscape video is centre-cropped, a Short fills.
   While Cluck's sheet is open (desktop) the players fold and the label row stays; they come back when it shuts, unless the header button
   was used in between (Tony, Oct 5: at 1366x768 the sheet had 177 px under them).
   Curated brainrots (Tony, Oct 5): CATS = his 8 playlists (3 on Oct 5, 5 on Oct 26; tools/client_generators/brainrot_list.py writes it, a hand-curated fallback for a failing Oct 26 feed). Each page load picks 5 random categories, one video each (Tony, Oct 29: "add 3 more brainrot vid for desktop"; Oct 31: "5 total"): docked
   shows the 5 in one sideways-scrolling row (4-5 load once a tenth of them is in the box: the half-peeking 4th at once, the 5th when scrolled to), the corner 2.
   Tony, Nov 14 (variant B, "go with bento style, the O one with the expand-jut-out button on mobile as video bkg"; html.ui-v7 ONLY, flag off = everything above):
   the 3.5-visible row is gone: docked is NO box, a bento mosaic, all 5 in view (the playing one large, span 6, + four span 3 on a 12-col grid; tapping
   a small one swaps it into the large slot, CSS order only, no iframe moves, no reload). The floating corner is two 9:16 players side by side, with – / ✕ above
   them (never over the picture, always shown). And phones SHOW it (the Oct 17 "phones get none" rule is lifted under ui-v7): a phone starts stashed as a 44x96 tab
   jutting from the screen edge whose background is a clipped slice of the playing first video (the live iframe itself, shown through the tab: nothing moves, so no
   reload, no ytimg request, and it really plays); tap = expands the corner. Sugar mode only, as before. Zero borders, radii 16 / 12, gaps on 4 8 12 16 24 32.
   BRAINROT-B2 (Tony, Nov 14, "too compact?? add more videos, vary their layout bento size"; "you are allowed to CROP the video ... its bkg"): docked v7 is 8 videos (all 8 categories, one each) in a
   full-width wall (SEAM below, every video cover-cropped to its tile; app.css BRAINROT-B2 block). A tap trades the first tile's cell with the tapped tile's (CSS custom property only, no iframe move).
   Height budget (Dec 2): the window is 234px; the Cluck sheet keeps its header + ask at 768.
   PR-E (Nov 30, "the brainrot video bento"): every tile is portrait (9:16 when the column is wide enough, taller when the 234px window needs it). BRICK-WALL (Dec 2): the dock is 4 columns of 2 tiles, each column shifted by its own fixed Y
   (seams at 130 / 55 / 180 / 95 px from the top of the 234px window; SEAM below), so the wall never lines up and no full-width hero exists (DOCK-FIT, Dec 1). All 8 tiles
   preload at mount (no data-src, no loading="lazy", no IntersectionObserver loading). OPTION 1 (Tony, Nov 30): the three torus copies are gone (.dupe, copyHTML, loadCopies), so the world is the one duo and 8 players is
   the cap; the window loops by PER-TILE vertical wrap (a tile whose bottom left the window's top is moved down one whole wall; same iframe, same timestamp, no reload) and sideways motion is locked.
   Every player pauses once the dock has been folded for KEEP_MS and plays again when it unfolds; a shorter fold never stops them.
   Each tile shows the splash's auto-skeleton block until ITS player reports playing; EVERY start (load, swap, unpause, the video's own loop) then
   waits out YouTube's measured pause/play glyph (HOLD_MS after state 1); buffering (state 3) in the middle of play returns the tile to the skeleton
   and holds the same way (except buffering inside the 1.5s re-entry grace after a tab return, TQ-FF9DBF), and
   initialDelivery / infoDelivery with playerState 1 counts as playing (autoplay can start before onStateChange is subscribed). The tiles are YouTube iframes, not <video> elements, so there is no
   canplaythrough: the IFrame API's playing state is the iframe equivalent. One state per tile: skeleton XOR video, never both, never neither, never a black box. A DEAD player shows the skeleton while its
   slot takes the category's next unused video; an exhausted category borrows another category's unused video (W105); with no spare anywhere the tile stays skeleton.
   DOUBLE BUFFER (TQ-E4DA19): a tile's players take turns (TQ-B29779): a restart is taken over by a hidden, already clean one (`back`, §backs below).
   DRIFT (Tony Nov 22, "the bento brainrot doesn't scroll automatically"): idle, the docked v7 window creeps up 12 px/s by itself (owner Nov 30: slower; was 24); it rests on hover, drag, focus, a hidden tab,
   stash, and prefers-reduced-motion (driftGo below).
   ICK5-NOROT (Tony Nov 18): width < 900px = none of it, no handle. Phones stay off for good (Tony Nov 20): the phone tab above is history. */
(() => {
  /* list:start (tools/client_generators/brainrot_list.py writes this block: [category, [[YouTube id, title, 1 = a Short]]]; don't hand-edit) */
  const CATS = [
    ["Parkour", [["z84bmLDzIIk", "Minecraft Parkour Gameplay No Copyright 4K (2 Hours)", 0], ["85z7jqGAGcc", "Minecraft Parkour Gameplay No Copyright (2 Hours)", 0], ["BXUA2FncVPI", "Minecraft Parkour Gameplay No Copyright 4K", 0], ["5ksFZIlktBY", "Minecraft Parkour Gameplay No Copyright 4K (1 HOUR)", 0], ["wxgSCIpoMQE", "Minecraft Parkour Gameplay No Copyright", 0], ["l9_9M1TetJQ", "Minecraft Parkour Gameplay No Copyright", 0], ["_A3po0HYwkY", "Minecraft Parkour Gameplay No Copyright (1 HOUR)", 0], ["u7kdVe8q5zs", "Minecraft Parkour Gameplay No Copyright", 0], ["0c4KWfPhgWA", "Minecraft Parkour Gameplay (No Copyright) 1 HOUR", 0], ["7mTTdWTw5p0", "Minecraft Parkour Gameplay NO COPYRIGHT", 0], ["952ILTHDgC4", "Minecraft Parkour Gameplay No Copyright (4K)", 0], ["YW7NV8J8oxI", "Minecraft Parkour Gameplay No Copyright (FREE TO USE)", 0], ["1DmWDZOdl6U", "Minecraft Parkour Gameplay NO COPYRIGHT", 0], ["r7QxFKBBTM8", "Minecraft Parkour Gameplay (NO COPYRIGHT)", 0], ["0vPT4tUFKWA", "Minecraft Parkour Gameplay (NO COPYRIGHT)", 0]]],
    ["Brainrot", [["lWJBIrpLq84", "Down in Ohio | TikTok Compilation 🤣", 0], ["tzD9OxAHtzU", "skibidi toilet", 1], ["AnoTVNqLJ-Q", "skibidi toilet 2", 1], ["brGo1JgwtrM", "skibidi toilet 3", 1], ["UvFroPxa67s", "skibidi toilet 4", 1], ["9S8yAqINOYs", "skibidi toilet 5", 1], ["iQWY6j4aGc8", "skibidi toilet 6", 1], ["wVNMVGY56Os", "skibidi toilet 7", 1], ["ImL2oQ_FxfU", "skibidi toilet 8", 1], ["U_lrep5F8gE", "skibidi toilet 9", 1], ["OHj0icF52tQ", "skibidi toilet 10", 1], ["mA5ShB4EmCo", "CG5 - GRIMACE (Original Song)", 0], ["-9kU8hM_iIc", "Just got the grimace shake! #shorts", 1], ["-LpYxiy9MsM", "The GRIMACE SHAKE Got Our Kids!", 1]]],
    ["Subway Surfers", [["ChBg4aowzX8", "Compilation PlayGame Subway Surfers On PC Non Stop 1 Hour HD", 0], ["L_fcrOyoWZ8", "Compilation PlayGame Subway Surfers / Subway Surf /2023/ On PC Non Stop 1 Hour HD", 0], ["AR24XK1WAb8", "Subway Surfers 1 Hour Compilation PlayGame Subway Surfers Subway Surf 2023 On PC Non Stop 1 Hour FHD", 0], ["178D8K_xa1Q", "Subway Surfers 1 Hour Compilation GamePlay Subway Surfers Subway Surf 2023 On PC Non Stop 1 Hour HD", 0], ["Xuv1wMsUz5c", "Compilation GAMEPLAY SUBWAY SURFERS 1 HOUR ON OMEN by HP Gaming Laptop 17", 0], ["p6zo3r6WxcU", "SUBWAY SURFERS GAMEPLAY 1 HOUR ON OMEN by HP Gaming Laptop 17", 0], ["0e0LFNaJupE", "Compilation Gameplay Subway Surfers - Subway Surf /2023/ Character FRANK On PC Non Stop 1 Hour FHD", 0], ["zqX0N4Pk1iI", "Compilation Gameplay Subway Surfers Subway Surf 2023 On PC Non Stop 1 Hour FHD", 0], ["GfQzoChf9Bw", "Compilation Gameplay Subway Surfers New Orleans 1 Hour Play On PC FHD", 0], ["NbgO7uM9pos", "Compilation PlayGame Subway Surfers UNLIMITED COINS Character KING On PC Non Stop HD", 0], ["Peg1INzz5_Q", "Compilation PlayGame Subway Surfers / Subway Surf /2023/ On PC FHD", 0], ["kaq9nTPPBzo", "There is Something Strange About Gameplay Subway Surfers / Subway Surf /2023/ Non Stop 1 Hour FHD", 0], ["G0cFZA-F2lk", "Compilation Gameplay Subway Surfers Subway Surf 2023 On PC Non Stop FHD", 0], ["6CPT08P-exM", "Compilation Gameplay Subway Surfers New Orleans /2023/ 1 Hour Character Tricky Play On PC HD", 0], ["DcVP5eNFCBY", "Compilation PlayGame Subway Surfers / Subway Surf /2023/ What Happen ?? Play On PC FHD", 0]]],
    ["Hydraulic Press", [["swLoxdPCJ54", "Hydraulic Press with coca #hydraulicpress #crushing #satisfying #asmr", 1], ["A6YhLxwDAuQ", "Hydraulic Press with coca #hydraulicpress #crushing #satisfying #asmr", 1], ["FOW5c4HOXpY", "Hydraulic Press with coca cans #hydraulicpress #crushing #satisfying #asmr", 1], ["SUPRvKfdp_I", "Hydraulic Press with beer cans #hydraulicpress #crushing #satisfying #asmr", 1], ["X_-eCxrgA-w", "Fanta Hydraulic Press  #hydraulicpress #asmr #crushing #satisfying #craft", 1], ["RtQLpo88J4U", "bricks Hydraulic Press  #hydraulicpress #asmr #crushing #satisfying #craft", 1], ["b_6fxkMS8yo", "bricks Hydraulic Press  #hydraulicpress #asmr #crushing #satisfying #craft #diy", 1], ["fw1ZcQwcQG0", "Toys Hydraulic Press  #hydraulicpress #asmr #crushing #satisfying #craft #diy", 1], ["kqDdwdWHC_E", "Donald trump Hydraulic Press  #hydraulicpress #asmr #crushing #satisfying #craft #diy #shorts #reels", 1], ["2VCRXsaOnss", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1], ["pOUEA4zOdLc", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1], ["Fctr6SRlOIM", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1], ["do5412RcyuA", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1], ["MTwlItvJcDU", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1], ["CWU6URX7L3E", "Crushing brick Hydraulic Press #hydraulicpress #crushing #satisfying #asmr", 1]]],
    ["Soap Cutting", [["aymLiWdcPKs", "Most satisfying thing you’ll see today! 🤤🧼 #ASMR #Shorts", 1], ["kG6CROtrjnU", "Oddly Satisfying Pink Soap Shredding ASMR! 😱💖 #shorts #oddlysatisfying #asmr", 1], ["LPYR_5j2V-k", "The crunch at the end is insane! 🧼💥 #soapcrushing #asmr#shorts", 1], ["7o1D51-dU3c", "The Most Satisfying Soap Crunch! 😍🔊 #shorts #satisfying #asmr #entertainment", 1], ["PldMs95p9hA", "Satisfying Soap Unboxing! 📦✨ | #shorts", 1], ["6e6_G53Olbo", "Wait for the first cut... 📦✂️ #soapcutting #asmr", 1], ["kBPjk_sLsiw", "Perfect grid cuts are so relaxing 🧼🎧 #oddlysatisfying #shorts", 1], ["CTjpTDRAhKo", "ASMR Soap Cutting Unboxing! 📦✨ #satisfying #soapcutting #asmr #unboxing #oddlysatisfying #shorts", 1], ["WHJBqWINe3c", "The Disturbing Truth About These 3 Soaps #shorts #TheDisturbingTruth #SoapTruth #SkincareRoutine", 1], ["MFI1UMApgIQ", "From dry to pink magic! 🧽🌸​ #Shorts #Reels #Satisfying #SpongeMagic #USA #Trending", 1], ["_gHcdcCFIJI", "July 2, 2026", 1], ["Znt4j7npwdY", "ASMR Hand Washing with Soap 🧼✨ So Clean & Super Satisfying! #shorts", 1], ["kQmWdVf_cTU", "Satisfying Soap Scraping ASMR 🧼✨ Relaxing Soap Shaving Sounds #shorts", 1], ["ijSJL8tq4vk", "Oddly Satisfying Soap Cutting ASMR 🧼 | Relaxing Soap Carving Sounds #shorts", 1], ["B1-lCAWE6Hc", "Oddly Satisfying Soap Cutting ASMR 🧼✨ | Relaxing Soap Carving Sounds #shorts", 1]]],
    ["Kinetic Sand", [["A8u2qte7zHE", "Very Satisfying ASMR Kinetic Sand Cutting / Relaxing Video 🐱❤️😇", 1], ["-bYrV6hvYvw", "Very Satisfying ASMR Kinetic Sand Cutting / Relaxing Video 🎈😇", 1], ["hmTwHu7zrW4", "Very Satisfying ASMR Kinetic Sand Cutting / Relaxing Video 🦖😇❤️", 1], ["yKoIUOpc3PU", "Very Satisfying ASMR Kinetic Sand Cutting / Relaxing Video ✂️😇❤️", 1], ["1RcnhbGlSb8", "🎄 Wait for the Roller... It's So Satisfying! 🤯 #shorts", 1], ["lAexz1ikYik", "Very Satisfying ASMR Kinetic Sand Cutting / Relaxing Video 🎈☁️😇", 1]]],
    ["Pressure Washing", [["bZCf_pDsogc", "Is the ground you usually see really clean#shorts#clean#hose#pressure", 1], ["55RttQwQM4w", "The high pressure cleaning machine has no problem cleaning cement slurry#shorts#clean#hose#machine", 1], ["1OIWVxQdcVQ", "The high pressure washer set is awesomer#shorts#hose#car#clean#machine", 1], ["sqinKXUmnaE", "Powerful Carpet Cleaning! Industrial Pressure Washer Removing Stubborn Stains 😱🔥 #shorts #cleaning", 1], ["-0tOHAy-jO4", "Heavy Duty High Pressure Water Jet in Action! Comment CLEAN for Supplier Contact #shorts #tools", 1], ["-7J5cDKtQEc", "High Pressure Cleaning Power See the Impact of a Pressure Washer on Street Surfaces  #shorts #clean", 1], ["nFb3NO0U9OY", "Witness the Power of High Pressure Water Jetting Impressive Impact Display for Cleaning Efficiency", 1], ["fOLHLYQmvb0", "pressure washer hose washer pressure washer and hose #shorts #homedecor #nature #flowers #gardening", 1], ["4Z828BHSnvY", "pressure washer hose pressure washer hose washer #shorts #how #useful #knowledge #home #machine", 1], ["4A6Ui_aR3xU", "pressure washer hose washer pressure washer and hose #shorts #lifehack #lifehack #instagood #tricks", 1], ["5RyefWn5FLE", "Can This Blast Away ANY Dirt  #shorts #cleaning #pressure #tools #diy #home #satisfy #water", 1], ["MYY9q4SlWjw", "Power Wash Anything in 10 Seconds  #shorts #carwash #cleaning #tools #pressure #diy #home #satisfy", 1], ["BG4EqWBYJSk", "High Pressure Water Gun with Home Car Washer in Action #shorts #carwash #pressure", 1], ["kuFe8fwPM9A", "Power Washer Water Jet – Satisfying Car Wash #shorts #pressurewash #carclean #satisfying #tools", 1]]],
    ["Marble Run", [["2KzIGSqvw8w", "Marble Track", 1], ["yHZxiOs_bVs", "Amazing Marble Race #satisfying", 1], ["nMkL-tIxYr4", "Marble Fun Race", 1], ["toLwaTZQDV0", "🔴🔵 Marbles + Wood Plate Display with LED Lights", 1], ["iG_G_g5kGHU", "Giant Marble Maze  #marblerun #marblerace #satisfying", 1], ["btm0Q81dcYk", "Colorful Marbles Cascade🟢🔴 #marblerun #satisfying #toys #marblerace", 1], ["YaB4QfowI4s", "🔥Epic Giant Marble Maze! #marblerun #satisfying #toys", 1], ["-2DJPsBasr4", "Swirl Funnel Marble Run 🔵⚡️ #marble #marblerun #asmr #satisfying", 1], ["f3MhS6U1UFA", "Silver Swirl Motion 🪐 #marblerun #satisfying #marblerace", 1], ["2RVXq-gPvHM", "Marble Motion Reverse 🧋🌪 #marble #satisfying #reels", 1], ["6GeTLIk8EOs", "What's wrong with these marbles? 🟢🔴🔵 #satisfying  #marblerun", 1], ["AaRcESykJlk", "Triple Marble Swirl 🌀 #marble #marblerun #satisfying #asmr", 1], ["svhVNQdd9yw", "Marble Run Funnel Reverse 🌪🟢 #shorts #marblerun #marble #satisfying", 1], ["0kjJyrz6lL4", "Wooden Marble Slide 🪵🟤 #shorts #marblerun #satisfying", 1], ["DIVRvJosC78", "Epic Reverse Marble Run 🔄", 1]]],
  ];
  // list:end
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const any = a => a[Math.floor(Math.random() * a.length)];
  const N = Math.min(document.documentElement.classList.contains("ui-v7") ? 8 : 5, CATS.length);   // B2 (Tony, Nov 14): 8 under html.ui-v7 only; flag off keeps the 5 of before
  const PICK = shuffle(CATS.map((_, i) => i)).slice(0, N), VIDS = PICK.map(c => any(CATS[c][1]));   // BRAINROT-B2: up to 8 random categories (all of them today), one video each, new every load (Tony, Oct 26: 3; Oct 29: 6; Oct 31: "5 total"; Nov 14: "add more videos"); the corner shows 2 (app.css)
  /* BRICK-WALL (Dec 2): the docked v7 wall's slots by tile count: 4 columns of 2 equal portrait tiles. SEAM = where the gap between two tiles
     in a column sits, in px from the dock's top (the dock window is DHpx; the same ratios hold when the window scales). A column's fixed
     offset o = seam - tile height - gap / 2, then o -= T + G while o > 0. order changes on a tap; --c / --r place each tile. */
  const SEAM = [130, 55, 180, 95], DH = 234, COLS = 4;

  const esc = t => t.replace(/[&"<]/g, c => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;" })[c]);
  const RM = matchMedia("(prefers-reduced-motion: reduce)");
  const G = 16, root = document.documentElement;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* blocked */ } return null; };
  const sess = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { /* blocked */ } return null; };
  const ico = id => `<svg class="ico" aria-hidden="true"><use href="#${id}"/></svg>`;
  /* no controls, no keyboard, no fullscreen, no annotations, no end screen of other channels; the title strip YouTube still draws is
     cropped off by the box (app.css .rot .vid iframe). The video itself can't be cached (cross-origin stream, YouTube's terms): the
     player is warmed instead, built off screen once the page settles, so it is already buffering when a question opens. */
  /* a slow link (Tony, Oct 5: 128 kbps 5G) gets no corner and no request to YouTube at all. ?slow=1|0 forces it (tests). Chrome says so
     (navigator.connection); Firefox and Safari don't, so the biggest real download of this page is timed (> 4 KB, not from a cache).
     A measurement is kept per device; with none this load (all from the service worker) the kept one holds, else fast. */
  const KBPS = 1000;                                                     // under 1 Mbps a ~1 MB player takes 10 s+
  function measure() {
    const c = navigator.connection;
    if (c) return !!c.saveData || /^(slow-2g|2g|3g)$/.test(c.effectiveType) || c.downlink < KBPS / 1000;
    const big = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")]
      .filter(e => e.name.startsWith(location.origin) && e.transferSize > 4096 && e.responseEnd > e.responseStart)
      .sort((a, b) => b.transferSize - a.transferSize)[0];
    return big ? big.transferSize * 8 / (big.responseEnd - big.responseStart) < KBPS : null;   // bits per ms = kbps
  }
  let slowV = null;
  function slow() {
    if (slowV !== null) return slowV;
    const f = new URLSearchParams(location.search).get("slow");
    if (f === "1" || f === "0") return (slowV = f === "1");
    const m = measure();
    if (m !== null) store("stem-slow", m ? "1" : "0");
    return (slowV = m !== null ? m : store("stem-slow") === "1");
  }
  /* ICK5-NOROT (Tony Nov 18): width < 900px = none of it, no handle (no corner, no players, no request to YouTube). Phones stay off for good
     (Tony Nov 20): the old PHONE (max-width: 700px) stashed-tab rule is deleted. */
  const NOROT = matchMedia("(max-width: 899.98px)");
  const v7 = () => root.classList.contains("ui-v7");                     // Tony, Nov 14: the variant B look + phones showing it live behind html.ui-v7 (fx.js sets it in <head>)
  const off = () => !!sess("stem-rot-off") || slow();   // ✕ for this session, or a slow link (a phone: NOROT)
  const src = (id, start) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}`
    + "&controls=0&disablekb=1&fs=0&iv_load_policy=3&rel=0&playsinline=1&modestbranding=1&enablejsapi=1&origin=" + encodeURIComponent(location.origin) + (start === undefined ? "" : "&start=" + start);
  /* keep the page's keyboard focus (Tony, Nov 17: "block it from taking focus"): an autoplaying player focuses itself when it loads, so the
     student's focus, and Escape for an open popover, ended up inside the cross-origin frame (stem-stuff-bugs brainrot-iframe-focus). We can't stop
     the frame calling focus(), so we hand focus back unless the user went in on purpose: the pointer is over that player, or Tab just moved it. */
  let lastFocus = null, lastTab = 0;
  document.addEventListener("focusin", e => { if (!(e.target instanceof HTMLIFrameElement)) lastFocus = e.target; }, true);
  document.addEventListener("keydown", e => { if (e.key === "Tab") lastTab = Date.now(); }, true);
  addEventListener("blur", () => setTimeout(() => {
    const f = document.activeElement;
    if (!(f instanceof HTMLIFrameElement) || !f.closest("#rot")) return;           // focus left the window (tab switch) or went to another frame
    if (f.matches(":hover") || Date.now() - lastTab < 800) return;               // the user chose the player
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); else f.blur();
  }, 0));
  /* W105 KEPT (owner, Nov 30): a player that reports a DEAD error shows the auto-skeleton while its slot takes its category's next unused
     video; an exhausted category borrows another category's unused video (main's fallback). With no spare in any category (or after the
     slot's 3 swaps) the tile stays skeleton: no black frame, no spinner. 153 is not swapped (no Referer: every video would fail the same).
     The player says so over postMessage (enablejsapi=1; origin= = it posts to this page only; the Referer already carries the origin, so
     YouTube learns nothing new): the page sends {"event":"listening"} every 250 ms until the player answers, then asks for onError and
     onStateChange, the same protocol YouTube's www-widgetapi.js speaks, without loading that script (one more script from YouTube, for 3
     messages). Playing = onStateChange 1, or initialDelivery / infoDelivery with playerState 1 (autoplay can start before the subscription);
     the frame is revealed HOLD_MS after that report, so YouTube's own start glyph fades unseen (TQ-F9EA74, showVideo below);
     after the first play, onStateChange 3 (buffering) shows the skeleton again until playing. The tiles are YouTube iframes, not <video>
     elements, so there is no canplaythrough; the playing state is the iframe equivalent. Error codes
     (developers.google.com/youtube/iframe_api_reference#onError): 2 bad id, 5 HTML5 player, 100 removed / private, 101 + 150 embedding off.
     tools/client_generators/brainrot_list.py drops non-embeddable ids before they ship. */
  const YT = "https://www.youtube-nocookie.com", DEAD = [2, 5, 100, 101, 150], shown = new Set(VIDS.map(v => v[0]));
  const slots = [], backs = [], tl = [];   // tl[i]: tile i (its category, swap budget, current video); option 1: one slot per tile, no copies; backs: §backs
  /* PR-E: one visual state per tile, the skeleton XOR the video (never both, never neither). Flag off keeps main's plain
     tiles (no data-state, no aria-busy): the old scroller has no skeleton and its frames report nothing to wait on. */
  function setState(s, state) {
    if (!v7()) return;
    const v = s.f.parentElement;
    if (!v) return;
    v.dataset.state = state;
    v.setAttribute("aria-busy", state === "video" ? "false" : "true");
  }
  /* TQ-F9EA74: YouTube draws its own pause/play glyph for 3.9-4.0 s after EVERY start: the first autoplay, a pause + play, a new video,
     and the loop of a video that ended (states -1, 3, 1). Measured Dec 22 + 26 with the real player. The frame is another site's, so the
     page can't hide the glyph; it keeps the skeleton over the tile HOLD_MS past the playing report instead. Buffering, then playing (3, 1) after a jump draws it too,
     so every way back from the skeleton holds. A seek back to 0 just before the end was tried: it draws the glyph
     for 4 s too, so a looping Short is covered at each loop. */
  const HOLD_MS = 4350;
  function showVideo(s) {
    if (!v7() || s.gone || s.T.out || s.reveal || s.f.parentElement?.dataset.state === "video") return;
    s.reveal = setTimeout(() => { s.reveal = 0; if (!s.gone) setState(s, "video"); }, HOLD_MS);
  }
  function cover(s) { clearTimeout(s.reveal); s.reveal = 0; setState(s, "skeleton"); }
  /* TQ-FF9DBF: on tab return YouTube rebuffers (state 3) for a moment; flipping every tile to the skeleton then
     flashes the whole dock wireframe until state 1. For REENTRY_MS after the tab becomes visible again (and while
     it is hidden) a buffering report keeps the loaded frame; past the grace, buffering skeletons as before. */
  const REENTRY_MS = 1500;
  let visAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return dropBacks();
    visAt = Date.now();
    slots.forEach(wake);
  });
  function listen(f, i, back) {
    const say = m => { try { f.contentWindow.postMessage(JSON.stringify({ ...m, id: i, channel: "widget" }), YT); } catch { /* not there */ } };
    const T = tl[i] ??= { c: PICK[i], left: 3, rej: 3, slots: [], backs: [], id: VIDS[i][0], title: VIDS[i][1], short: VIDS[i][2], a: VIDS[i][3], b: VIDS[i][4] };
    const s = { f, say, T, i, back, t: 0, heard: false, gone: false, played: false, reveal: 0, want: true, paused: false, stop: 0, seen: false, last: 0, st: "load", go: Date.now() };
    if (!back) { T.slots.push(s); slots.push(s); }
    f.addEventListener("load", () => {
      clearInterval(s.t); s.heard = s.gone = s.played = s.paused = s.seen = false; s.last = 0;
      s.since = s.dur = s.pos = 0; s.go = Date.now(); s.rate = 1; s.st = "load"; delete s.slow;
      if (!s.back) cover(s);   // a reload (a swap) starts on the skeleton and the hold again
      let n = 0;
      s.t = setInterval(() => { if (s.heard || ++n > 40) clearInterval(s.t); else say({ event: "listening" }); }, 250);
    });
    return s;
  }
  /* W105: the category's next unused video, else another category's; never one already shown. The tile stays skeleton until the
     replacement's own player plays. */
  function swap(s, budget = "left") {
    const T = s.T, free = k => CATS[k][1].filter(v => !shown.has(v[0]));
    const ks = free(T.c).length ? [T.c] : CATS.map((_, k) => k).filter(k => free(k).length);
    if (!ks.length || T[budget] < 1) return false;
    T[budget]--; dropBacks(T.backs);
    const c = any(ks), [id, t, short, a, b] = any(free(c));
    shown.add(id); Object.assign(T, { c, id, title: t, short, a, b, failed: false, stuck: 0 });
    for (const o of T.slots) { o.gone = true; cover(o); o.f.title = `${t}, muted`; o.f.parentElement.classList.toggle("short", !!short); setSrc(o.f, src(id, startOf(a)));
      const p = o.f.parentElement.querySelector(".sk img"); if (p) { p.classList.remove("ok"); if (NOROT.matches || off()) p.removeAttribute("src"); else p.src = frame(id); } }   // the tile's front takes the new video, and its picture; take() and a back never touch the picture
    return true;
  }
  /* TQ-E86F20: the video's first frame covers the blue block until the video is clean. The black video (mA5ShB4EmCo) takes its 16:9 thumbnail instead. A 404 still has a 120x90 body, so `ok` needs more. */
  const frame = id => `https://i.ytimg.com/vi/${id}/${id === "mA5ShB4EmCo" ? "maxresdefault" : "frame0"}.jpg`;
  function setSrc(f, url) { if (f.hasAttribute("src")) f.src = url; else f.dataset.src = url; }   // a live iframe reloads; a flag-off 4-5 not loaded yet takes it when it shows
  /* == §backs == TQ-E4DA19 + TQ-B29779: a tile's players take turns. One is in front; the others (`back`) wait hidden, parked at the start. A parked one is played at 0.25x early enough for
     YouTube's 4 s sign to run out unseen, turns 1x so that it reaches A as the front reaches B, takes over, and the old front is parked at the end of the queue: no new load. One is seen for
     P = B - A, so K = 1 + ceil((A' + 4.35) / P) players, 2 to 4 (A' = from the seek point to A); a clip that needs more is swapped out unseen. An entry may choose its part,
     [id, title, short, A, B] (else A = 2 s, 1.5 under 8 s; B = the end - 0.1). CAP spares over all tiles (6: with 10, dropped frames at 4x CPU rose 67 %; with 6, 3 %); a back never touches the tile's state. Not clean in time: the cover, as before. */
  const LEAD = 8, CAP = 6, WARM = 4.45;
  const startOf = a => a === undefined ? undefined : Math.max(0, Math.floor(a - 2));
  const posOf = s => s.pos + (s.last === 1 ? (Date.now() - s.at) / 1000 * s.rate : 0);
  const part = (A, B, wait = HOLD_MS / 1000) => { const P = B - A, lead = A - startOf(A); return { A, B, P, lead, K: P > 0 ? Math.max(2, 1 + Math.ceil((lead + wait) / P)) : 99 }; };
  function plan(f) {   // from the front's latest duration (it comes rounded up first, exact once it plays)
    const { a, b } = f.T, A = f.dur < 8 ? 1.5 : 2, B = f.dur - .1;
    const own = (a !== undefined || b !== undefined) && part(a ?? A, b ?? B);
    const p = own && own.K <= 4 ? own : part(A, B);   // a chosen part that is too short is our data error: the default part, not a reject
    return p.K <= 4 ? p : part(1.15, B, .75 * WARM + .5);   // under 3.6 s: show from 1.15 s, all of the way there in slow motion; 4 players carry it down to 3 s
  }
  const left = f => plan(f).B - posOf(f);
  const clean = b => !!b?.since && Date.now() - b.since >= HOLD_MS;
  function untilTurn(f, p) {   // seconds until the head of the queue takes over: a clip shorter than the sign's 4.35 s loops first, so its turn is the first loop at which it can be clean
    const h = f.T.backs[0], need = h?.since ? (HOLD_MS - Date.now() + h.since) / 1000 : WARM;
    let t = left(f);
    if (p.B > f.dur - .2) while (t < need) t += f.dur;   // a chosen part that ends early does not loop there: late is fine
    return t;
  }
  const cmd = (s, func, ...args) => s.say({ event: "command", func, args });
  function rate(s, r) { s.pos = posOf(s); s.at = Date.now(); s.rate = r; s.slow = r < 1; cmd(s, "setPlaybackRate", r); }
  function park(b) {
    const at = startOf(plan(b.T.slots[0]).A);
    cmd(b, "pauseVideo"); cmd(b, "seekTo", at, true);
    Object.assign(b, { st: "park", since: 0, pz: false, go: Date.now(), last: 2, rate: 1, pos: at, at: Date.now(), slow: undefined });
  }
  function warm(b) { Object.assign(b, { st: "warm", since: 0, go: Date.now() }); rate(b, .25); cmd(b, "playVideo"); }
  function drop(b) { if (!b) return; b.gone = true; clearInterval(b.t); b.f.remove(); backs.splice(backs.indexOf(b), 1); b.T.backs.splice(b.T.backs.indexOf(b), 1); }
  const dropBacks = (list = backs) => [...list].forEach(drop);
  function makeBack(f) {
    const n = f.f.cloneNode(false);
    Object.assign(n, { src: src(f.T.id, startOf(plan(f).A)), className: "back", inert: true });   // inert: it never takes the keyboard
    f.f.parentElement.append(n);
    const b = listen(n, f.i, true); backs.push(b); f.T.backs.push(b);
  }
  function take(b) {   // the head of the queue goes in front; the old front is parked at the tail
    const T = b.T, f = T.slots[0];
    clearTimeout(f.reveal); clearTimeout(f.stop); f.reveal = f.stop = 0; f.played = false;
    slots.splice(slots.indexOf(f), 1, b); T.slots[0] = b; backs.splice(backs.indexOf(b), 1, f); T.backs.shift(); T.backs.push(f); T.failed = false;
    Object.assign(b, { back: false, played: true, seen: true, want: true, paused: false });
    b.f.classList.remove("back"); if (b.slow) rate(b, 1);
    f.back = true; f.f.inert = true; f.f.classList.add("back"); park(f);
    setState(b, "video");
  }
  function reject(s) {   // too short for 4 players: the next video, without a word; its own budget of 3. Nothing left: covered and paused
    cover(s);
    if (!swap(s, "rej")) { tell(s, false); s.T.out = true; dropBacks(s.T.backs); }
  }
  function tick() {
    if (!shouldPlay() || !torus() || document.hidden) return dropBacks();
    for (const f of [...slots]) {
      if (f.gone || f.T.out || !f.dur) continue;
      const p = plan(f), now = left(f), head = f.T.backs[0];
      if (p.K > 4) { reject(f); continue; }
      if (now <= 0 && clean(head) && head.last === 1 && (Math.abs(posOf(head) - p.A) <= .3 || now < -1)) { take(head); continue; }   // now < -1: a chosen part, the front ran past B and will not loop: late is fine
      const first = untilTurn(f, p);
      [...f.T.backs].forEach((b, n) => {
        const turn = first + n * p.P;
        if (b.st === "park") { if (turn <= p.lead + .75 * WARM + 1 && (b.pz || Date.now() - b.go > 1000)) warm(b); }   // not before its pause is told: a play that overtakes the pause changes nothing and tells nothing
        else if (b.st === "load") { if (Date.now() - b.go > 15000) { b.T.stuck = Date.now() + 60000; drop(b); } }   // it never answered: its place goes to another tile
        else if (b.st === "warm") {
          if (posOf(b) - p.A > .3 && turn > .5) park(b);                 // it missed its turn
          else if (!b.since && Date.now() - b.go > 3000) { if (!b.pz) b.T.stuck = Date.now() + 60000; drop(b); }   // told to play, never did; its pause never reported either: no spares for a minute, else one is made all the time
          else if (b.slow && p.A - posOf(b) >= turn) rate(b, 1);
        }
      });
    }
    const w = shelf.getBoundingClientRect(), inView = v => { const r = v.getBoundingClientRect(); return r.bottom > w.top && r.top < w.bottom; };
    slots.filter(f => !f.gone && !f.T.out && !f.T.failed && !(f.T.stuck > Date.now()) && f.dur && f.last === 1 && f.T.backs.length < plan(f).K - 1 && (f.T.backs.length || left(f) <= LEAD && inView(f.f.parentElement)))
      .sort((x, y) => left(x) - left(y)).forEach(f => {   // least time left first; a tile gets all its spares or none
        let need = plan(f).K - 1 - f.T.backs.length;
        if (backs.length + need <= CAP) while (need--) makeBack(f);
      });
  }
  addEventListener("message", e => {
    const s = e.origin === YT && [...slots, ...backs].find(x => x.f.contentWindow === e.source);
    if (!s || s.gone) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === "readyToListen") return s.say({ event: "listening" });   // www-widgetapi.js answers it the same way
    if (!s.heard) {
      s.heard = true;
      s.say({ event: "command", func: "addEventListener", args: ["onError"] });
      s.say({ event: "command", func: "addEventListener", args: ["onStateChange"] });
      if (!s.back) { if (s.want) s.seen = true; else playing(s, false); }
    }
    const info = m.info && typeof m.info === "object" ? m.info : {}, ps = info.playerState, st = m.event === "onStateChange" ? m.info : ps;
    if (info.duration) s.dur = info.duration;
    if (s.back && s.st === "park") {   // nothing a parked player says counts, but its own pause
      if (st === 2) s.pz = true; else if (st === 1 && Date.now() - s.go > 500) park(s);   // still playing: park it again
      return;
    }
    if (info.playbackRate) s.rate = info.playbackRate;
    if (typeof st === "number" || typeof info.currentTime === "number") { s.pos = info.currentTime ?? posOf(s); s.at = Date.now(); }
    if (s.back) {
      if (m.event === "onError") { s.T.failed = true; return drop(s); }   // refused: one new try in the next round
      const was = s.last;
      if (typeof st === "number") s.last = st;
      if (s.st === "load") {
        if (st !== 1) return;   // a new one's first playing report: too early for its turn = park it, else it warms from here
        const f = s.T.slots[0], p = plan(f);
        if (untilTurn(f, p) + s.T.backs.indexOf(s) * p.P > p.lead + .75 * WARM + 1) return park(s);
        Object.assign(s, { st: "warm", pz: true, since: Date.now(), go: Date.now() }); rate(s, .25);
      } else if (st === 2) { if (s.pz) park(s); else s.pz = true; }          // the park's own pause, else the browser paused it
      else if (st === 1) { if (s.pz && m.event === "onStateChange") s.since ||= Date.now(); }   // the sign's 4 s start here
      else if (typeof st === "number") { s.since = 0; if (st !== was) s.go = Date.now() + 5000; }   // buffering: they start again, and it gets 8 s to go on
      return;
    }
    const head = s.T.backs[0];
    if (clean(head) && (st === -1 || st === 0 || st === 3 && s.played && left(s) < .5)) { s.last = st; return take(head); }   // the front ended first
    if (st === -1 || st === 0) s.T.failed = false;
    if (typeof ps === "number") s.last = ps;
    if ((m.event === "initialDelivery" || m.event === "infoDelivery") && ps === 1) { s.played = true; showVideo(s); }
    if (m.event === "onStateChange") {
      s.last = m.info;
      if (m.info === 1) { s.played = true; showVideo(s); }                   // playing: reveal, after the start glyph (TQ-F9EA74)
      else if (m.info === 3 && s.played) { clearTimeout(s.reveal); s.reveal = 0; if (!document.hidden && Date.now() - visAt > REENTRY_MS) setState(s, "skeleton"); }   // buffering: skeleton, except in the re-entry grace (TQ-FF9DBF)
      else if (m.info === -1 || m.info === 0 || m.info === 2) cover(s);   // ended, looping or paused: the glyph is up until HOLD_MS after the next playing report
    }
    if (m.event === "onError") { cover(s); dropBacks(s.T.backs); if (DEAD.includes(m.info)) swap(s); }   // W105: skeleton during the swap
  });
  /* every live player plays only while the dock shows; the dock folded (or parked) pauses all of them after KEEP_MS, so a quick hide + show has no
     new start: no glyph, no wait. Never on screen (built parked), under 900px or closed for the session: they stop at once. */
  const KEEP_MS = 10000;
  const shouldPlay = () => on && !(el && el.classList.contains("docked") && stashed) && !NOROT.matches;
  function playAll() {
    if (!el) return;
    const play = shouldPlay();
    if (!play) dropBacks();
    for (const s of slots) { s.want = play; playing(s, play); }
  }
  /* a player the browser paused (tab away) does not start by itself: one playVideo, on tab return or on Show */
  function wake(s) {
    if (!s.want || !s.heard || s.gone || s.paused || s.last !== 2) return;
    s.last = 0; s.say({ event: "command", func: "playVideo", args: [] });
  }
  function playing(s, on) {
    if (on) { s.seen = true; clearTimeout(s.stop); s.stop = 0; wake(s); } else if (s.heard && s.seen && !s.paused && !s.stop && !NOROT.matches && !off()) { s.stop = setTimeout(() => { s.stop = 0; tell(s, false); }, KEEP_MS); return; }
    if (on || !s.seen || NOROT.matches || off()) tell(s, on);
  }
  function tell(s, on) { if (!s.heard || s.paused === !on || on && s.T.out) return; s.paused = !on; if (on) { s.last = 0; cover(s); } s.say({ event: "command", func: on ? "playVideo" : "pauseVideo", args: [] }); }
  function torus() { return !!el && el.classList.contains("docked") && v7(); }

  let el = null, duo = null, world = null, shelf = null, order = [], tab = null, link = null, stashed = innerHeight < 700, corner = store("stem-rot") || "bl", picked = store("stem-rot-pick") === "1", on = false, showT = 0, drag = null;
  const desk = () => innerWidth >= 720;
  const docked = () => root.classList.contains("side");                // side by side: its own slot above the notes
  let userMin = false;                                                   // the – button, the only way to fold it when docked
  /* shown by default, muted, playing; only you fold it (Tony, Oct 6: "must mute autoplay and shown by default, u can hide later").
     Gone: the fold while Cluck's sheet is open (Oct 5) and the fold under reduced motion, which made "Show" a dead click */
  const width = () => (desk() && !v7() ? 320 : 176);   // v7: the corner is two 84px 9:16 players + 8 gap, whatever the screen
  /* one tile: its card, the shared auto-skeleton block and its iframe (no "Playing" chip: these are background videos, TQ-A44A24). PR-E, v7 only: the 8 tiles are the only players,
     ever (option 1: no copies; no data-src, no loading="lazy"); data-state flips skeleton -> video only when THIS iframe's player reports
     playing. Flag off: main's plain tile (no skeleton, no data-state) and main's lazy 4-5 (data-src + loading="lazy"). */
  const tileShell = (i, short, live, id) => `<div class="vid${short ? " short" : ""}" data-k="${i}"${live ? ' data-state="skeleton" aria-busy="true"' : ""}>${live ? '<span class="sk auto-skeleton" data-animate="true" aria-hidden="true"><span class="auto-skeleton__block auto-skeleton__block--media"></span>' + `<img alt="" src="${frame(id)}"></span>` : ""}`;
  const vidHTML = ([id, t, short, a], i) => { const live = v7(), lazy = !live && i > 2;
    return `${tileShell(i, short, live, id)}<iframe ${lazy ? "data-src" : "src"}="${src(id, startOf(a))}" title="${esc(t)}, muted"${!live && i > 1 ? ' loading="lazy"' : ""} allow="autoplay; encrypted-media; picture-in-picture; compute-pressure" referrerpolicy="strict-origin-when-cross-origin" tabindex="-1"></iframe></div>`; };
  function build() {
    el = document.createElement("div");
    el.id = "rot"; el.className = "rot"; el.setAttribute("role", "region"); el.setAttribute("aria-label", "Video corner"); el.hidden = true;
    shelf = document.createElement("div"); shelf.className = "shelf";   // the dock's window (docked v7: a fixed height, the per-tile wrap inside it)
    duo = document.createElement("div"); duo.className = "duo";
    duo.innerHTML = VIDS.map((v, i) => vidHTML(v, i)).join("");
    duo.insertAdjacentHTML("beforeend", `<div class="ctl"><button type="button" data-act="min" aria-label="Make video small">${ico("i-min")}</button><button type="button" data-act="x" aria-label="Hide video for now">${ico("i-x")}</button></div>`);   // a child of the duo, not of the first player: v7 floats it above the picture, flag off still lays it on the first player's corner
    /* the window (html.ui-v7 only): the world is the one mosaic (option 1: no copies), moved up by a transform and wrapped per tile. */
    duo.querySelectorAll("iframe").forEach((f, i) => listen(f, i));
    setInterval(tick, 50);   // §backs
    duo.querySelectorAll(".sk img").forEach(p => p.addEventListener("load", () => p.classList.toggle("ok", p.naturalWidth > 120)));
    world = document.createElement("div"); world.className = "world"; world.append(duo);
    tab = document.createElement("button");
    Object.assign(tab, { type: "button", className: "rtab" }); tab.dataset.act = "open"; tab.setAttribute("aria-label", "Show video");
    const hd = document.createElement("div"); hd.className = "rot-hd";      // docked only (app.css): the column's label row
    hd.innerHTML = `<span class="xb-label" aria-hidden="true">${ico("i-chat")}<span>Explain</span></span><button type="button" class="rot-link"></button>`;
    link = hd.lastElementChild;
    /* the scroll cue (docked only, app.css .shelf): a fade over the edge that has more row behind it, the box's own colour; off at that end */
    shelf.innerHTML = '<span class="fade l" aria-hidden="true"></span><span class="fade r" aria-hidden="true"></span>';
    shelf.prepend(world);
    /* flag off keeps main's lazy 4-5: loading="lazy" alone still fetches a frame a few screens off (Chromium's lazy-load margin), so their
       src goes in when a tenth of the tile first shows inside the scroller (v7 preloads all 8 at mount: no data-src above). */
    const later = [...duo.querySelectorAll("iframe[data-src]")];
    if (later.length) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting || e.intersectionRatio < 0.1) return; io.unobserve(e.target); const f = e.target.querySelector("iframe"); f.src = f.dataset.src; f.removeAttribute("data-src"); }), { threshold: [0.1] });
      later.forEach(f => io.observe(f.parentElement));
    }
    const ends = () => { const x = duo.scrollLeft, max = duo.scrollWidth - duo.clientWidth; shelf.classList.toggle("at-start", x <= 1); shelf.classList.toggle("at-end", x >= max - 1); };
    duo.addEventListener("scroll", ends, { passive: true }); addEventListener("resize", ends); new ResizeObserver(() => { ends(); measureTiles(); }).observe(duo);
    ends();
    el.append(hd, shelf, tab);                               // all stay put: moving an iframe reloads it, so stashing only hides the duo
    order = VIDS.map((_, i) => i); cells(); torusInput();
    home();
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-act]");
      const t = !b && v7() && docked() && e.target.closest(".vid");
      if (t) { bigger(t); return; }
      if (!b) { el.classList.add("show"); clearTimeout(showT); showT = setTimeout(() => el.classList.remove("show"), 3000); return; }
      if (b.dataset.act === "min") { stashed = userMin = true; place(); }
      else if (b.dataset.act === "open") { stashed = userMin = false; if (!docked()) picked = true; place(true); }   // asked for: shown even if every corner is busy
      else if (b.dataset.act === "x") { sess("stem-rot-off", "1"); sync(); }
    });
    el.addEventListener("keydown", e => {
      const t = (e.key === "Enter" || e.key === " ") && e.target.matches?.(".vid[role=button]") && e.target;
      if (t) { e.preventDefault(); bigger(t); }
    });
    el.addEventListener("pointerdown", e => {
      if (e.button > 0 || stashed || docked() || e.target.closest("button")) return;
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    el.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      drag.moved = true; el.classList.add("drag"); el.classList.remove("snap");
      el.style.transform = `translate(${e.clientX - drag.x0}px, ${e.clientY - drag.y0}px)`;
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null; el.classList.remove("drag");
      if (!d.moved) return;
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      corner = (cy < innerHeight / 2 ? "t" : "b") + (cx < innerWidth / 2 ? "l" : "r");
      picked = true; store("stem-rot", corner); store("stem-rot-pick", "1"); place(true);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }
  /* v7 docked mosaic: the tapped tile takes the first cell (the .hero class + CSS order; the iframes never move, so nothing reloads) */
  function bigger(v) {
    const slot = order.indexOf(+v.dataset.k);
    if (slot < 1) return;
    [order[0], order[slot]] = [order[slot], order[0]];   // the two trade cells; the iframe never moves
    cells(); tiles(); measureTiles();   // the tile swap changes the tile tops: re-measure once (not per frame)
  }
  /* order[slot] = the tile in that cell (slot 0 = the first cell); brick wall: slot -> column / row, 2 tiles per column */
  function cells() {
    el.querySelectorAll(".vid[data-k]").forEach(v => {
      const slot = order.indexOf(+v.dataset.k);
      v.style.setProperty("--c", slot % COLS + 1);
      v.style.setProperty("--r", Math.floor(slot / COLS) + 1);
      v.classList.toggle("hero", slot === 0);
    });
  }
  /* BRICK-WALL 4px grid: the tile width from the column count, its height the portrait height rounded to 4px, but never shorter than the
     dock window less one mortar gap: with the #802 clamp the notes column is ~400px, so a 9:16 tile is ~168px and a 234px window would
     leave a bottom gap just before a tile wraps. A row of 228 (234 - 8, on 4) keeps the two-tile column covering the window at every
     scroll phase. The rows are fixed and every tile stretches to its row, so every tile is the same size and portrait. */
  function fitRows() {
    if (!duo) return;
    const w = duo.getBoundingClientRect().width;
    if (!w) return;
    const gap = parseFloat(getComputedStyle(duo).gap) || 8;
    const col = (w - (COLS - 1) * gap) / COLS;
    const T = Math.max(4, Math.round(col * 16 / 9 / 4) * 4, Math.ceil((DH - gap) / 4) * 4);
    duo.style.gridTemplateRows = `${T}px ${T}px`;
    measureTiles();   // the rows are set: re-measure the tile tops / heights, then paint (the view starts at the top of the block)
  }
  /* the wrap input (docked v7): the window is the one mosaic (option 1: no copies), moved up by mv.y and wrapped to one block (H), so going past the
     bottom shows the top again. Sideways motion is locked (mv.x stays 0: horizontal wheel / drag deltas are ignored). Wheel and touch / pointer drag move
     it (rAF, transform only); a fling coasts unless reduced motion. The wheel is the one non-passive listener: it is the dock's own, and only while the
     pointer is over the dock (no page scroll there). The view starts at the top of the block (mv = 0 / 0); the tests wheel a row into the window instead
     of the product starting offset. */
  const mv = { x: 0, y: 0, vy: 0, raf: 0, coast: 0, drag: null, suppress: false };
  const wrap = (v, m) => m > 0 ? ((v % m) + m) % m : 0;
  /* PR-E OPTION 1 + BRICK-WALL: the wall loops by PER-TILE wrap. A tile whose bottom left the window's top is moved down one whole wall
     (H = 2 * (tile + gap), so the two tiles per column swap places) with its own transform; the iframe stays the same node, so it keeps
     playing (a transform never reloads it). Each column's fixed offset is a `top` (--oy), so it does not move the grid rows. Measured on
     mount, after fitRows / a layout change / the tile swap and on resize; paint() only reads the cached tops and H, never the layout. */
  let H = 0, tileEls = [], tileTops = [], tileHs = [], wrapped = [];
  function measureTiles() {
    if (!duo || !shelf || !torus() || !duo.offsetWidth || el.classList.contains("stashed")) return;
    tileEls = [...duo.querySelectorAll(".vid[data-k]")];
    const gap = parseFloat(getComputedStyle(duo).gap) || 8, T = tileEls[0]?.offsetHeight || 0;
    const win = shelf.clientHeight || DH;
    const off = SEAM.map(s => { let o = s / DH * win - T - gap / 2; while (o > 0) o -= T + gap; return o; });
    for (const v of tileEls) { v.style.setProperty("--oy", off[order.indexOf(+v.dataset.k) % COLS] + "px"); v.style.transform = ""; }   // the measured layout changed: drop any old wrap
    const dr = duo.getBoundingClientRect();
    tileTops = tileEls.map(v => v.getBoundingClientRect().top - dr.top); tileHs = tileEls.map(v => v.offsetHeight);
    H = 2 * (T + gap);   // one whole wall: after two tiles of a column, the first is back at the same seam
    wrapped = []; paint();
  }
  function paint() {
    mv.raf = 0;
    const wy = wrap(mv.y, H);
    world.style.transform = `translate3d(0, ${-wy}px, 0)`;
    for (let i = 0; i < tileEls.length; i++) {
      const up = H > 0 && tileTops[i] + tileHs[i] - wy <= 0;   // fully above the window's top: reappear below the last row
      if (up === !!wrapped[i]) continue;
      wrapped[i] = up;
      tileEls[i].style.transform = up ? `translate3d(0, ${H}px, 0)` : "";
    }
  }
  function nudge(dy) { mv.y += dy; if (!mv.raf) mv.raf = requestAnimationFrame(paint); }
  function stopCoast() { cancelAnimationFrame(mv.coast); mv.coast = 0; mv.vy = 0; }
  function coast() { mv.vy *= .92; nudge(mv.vy); mv.coast = Math.abs(mv.vy) > .3 ? requestAnimationFrame(coast) : (driftGo(), 0); }
  /* leaving the dock: the corner's duo is a plain 2-up, so drop the window's transform and every tile wrap */
  function unwrap() {
    for (const v of tileEls) v.style.transform = "";
    wrapped = [];
    if (world) world.style.transform = "";
  }
  /* the drift (Tony, Nov 22: "the bento brainrot doesn't scroll automatically"): idle, the world creeps up by itself, DRIFT px a second, so the wrap
     shows every tile without a wheel. It rests while the pointer is over the dock, a pointer drag or a coast is on, focus is inside it, the tab is
     hidden, the dock is stashed / parked / not the v7 dock, and for good under prefers-reduced-motion. place() / the events below restart it.
     Owner Nov 30: slower scroll speed (12 px/s; was 24). */
  const DRIFT = 12; let driftRaf = 0, driftT = 0, over = false;
  const drifting = () => torus() && on && !stashed && !el.hidden && !el.classList.contains("parked") && !RM.matches && !document.hidden && !over
    && !mv.drag && !mv.coast && !el.contains(document.activeElement);
  function driftStep(t) {
    driftRaf = 0;
    if (!drifting()) { driftT = 0; return; }
    if (driftT) nudge(Math.min(t - driftT, 100) * DRIFT / 1000);   // a long gap (a throttled frame) never jumps
    driftT = t; driftRaf = requestAnimationFrame(driftStep);
  }
  function driftGo() { if (!driftRaf && drifting()) { driftT = 0; driftRaf = requestAnimationFrame(driftStep); } }
  function torusInput() {
    shelf.addEventListener("pointerenter", () => { over = true; });
    shelf.addEventListener("pointerleave", () => { over = false; driftGo(); });
    el.addEventListener("focusout", () => setTimeout(driftGo, 0));
    document.addEventListener("visibilitychange", driftGo);
    RM.addEventListener("change", driftGo);
    shelf.addEventListener("wheel", e => {
      if (!torus()) return;
      e.preventDefault(); stopCoast();
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      nudge(e.deltaY * k);   // sideways is locked (option 1): a horizontal wheel delta is ignored
    }, { passive: false });
    shelf.addEventListener("pointerdown", e => {
      mv.suppress = false;
      if (!torus() || e.button > 0) return;
      stopCoast(); mv.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ly: e.clientY, moved: false };
    }, { passive: true });   // no capture yet: capturing at pointerdown retargets the click to the shelf, so a tap never reached the tile
    shelf.addEventListener("pointermove", e => {
      const d = mv.drag; if (!d || e.pointerId !== d.id) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.moved = true; try { shelf.setPointerCapture(e.pointerId); } catch { /* synthetic */ }   // a drag (not a tap) owns the pointer
      const ey = e.clientY - d.ly; d.ly = e.clientY;
      nudge(-ey); mv.vy = .6 * mv.vy - .4 * ey;   // sideways is locked: only the vertical drag moves the world
    }, { passive: true });
    const release = e => {
      const d = mv.drag; if (!d || (e && e.pointerId !== d.id)) return;
      mv.drag = null;
      if (!d.moved) return;
      mv.suppress = true;   // the tap that ends a drag is not a tap on a tile
      if (!RM.matches && Math.abs(mv.vy) > 1) mv.coast = requestAnimationFrame(coast); else mv.vy = 0;
    };
    shelf.addEventListener("pointerup", release, { passive: true }); shelf.addEventListener("pointercancel", release, { passive: true });
    shelf.addEventListener("click", e => { if (mv.suppress) { mv.suppress = false; e.stopPropagation(); e.preventDefault(); } }, true);
  }
  /* the small ones are buttons ("show this one big") only in the docked v7 mosaic; everywhere else they are plain frames */
  function tiles() {
    const on = v7() && !!el && el.classList.contains("docked") && !el.classList.contains("stashed");
    duo.querySelectorAll(".vid").forEach(v => {
      const small = on && !v.classList.contains("hero");
      if (small) { v.setAttribute("role", "button"); v.tabIndex = 0; v.setAttribute("aria-label", "Show big: " + v.querySelector("iframe:not(.back)").title); }
      else for (const a of ["role", "tabindex", "aria-label"]) v.removeAttribute(a);
    });
  }
  /* the band it may use: under the top of the page, above the bottom bar. lift = the gap kept under it (from the window's bottom) */
  function band(h) {
    const dock = document.getElementById("dock"), top = G + 8;
    const lift = (dock && dock.getClientRects().length && root.classList.contains("dock-bottom") ? innerHeight - dock.getBoundingClientRect().top : 0) + G;   // a hidden bar (a bank on a phone, app.css C8) takes no room
    return { top, floor: Math.max(top, innerHeight - lift - h), lift };
  }
  const live = () => [...document.querySelectorAll("#q .opt, #q .ff, #q .send, #mcGo, #padFab, #wish .wchip, .cl-cta, #cluckBtn, #rwHud, #orig .orig-sol, #orig .orig-peek")].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
  const covers = (x, y, w, h) => live().some(c => x < c.right + 4 && x + w > c.left - 4 && y < c.bottom + 4 && y + h > c.top - 4);
  function spot(c, w, h) {
    const b = band(h), right = c[1] === "r";
    return { c, x: right ? innerWidth - w - G : G, y: c[0] === "t" ? b.top : b.floor };
  }
  /* anchor it to corner c (inset ex from the side, top or lift from the bottom); slide in from where it was (FLIP) when animate */
  function pin(c, ex, top, lift, animate) {
    const was = el.getBoundingClientRect(), right = c[1] === "r", bottom = c[0] === "b";
    Object.assign(el.style, { left: right ? "auto" : ex + "px", right: right ? ex + "px" : "auto",
      top: bottom ? "auto" : top + "px", bottom: bottom ? lift + "px" : "auto", transform: "" });
    el.classList.remove("snap");
    if (!animate || RM.matches) return;
    const now = el.getBoundingClientRect();
    el.style.transform = `translate(${was.left - now.left}px, ${was.top - now.top}px)`;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("snap"); el.style.transform = ""; }));
  }
  /* its parent: the notes column when side by side, else the page (the floating corner). Only a layout change moves it */
  function home() {
    const work = document.getElementById("work"), dock = docked() && !!work;
    if (dock && el.parentElement !== work) work.prepend(el);
    else if (!dock && el.parentElement !== document.body) document.body.append(el);
    const was = el.classList.contains("docked");
    el.classList.toggle("docked", dock);
    if (dock) { Object.assign(el.style, { left: "", right: "", top: "", bottom: "", transform: "" }); stashed = userMin; }
    else if (was) { stashed = userMin || innerHeight < 700; unwrap(); }   // back to the floating corner's own rule (a short window: it would cover the page)
  }
  function place(animate) {
    if (!el) return;
    home();
    if (el.classList.contains("docked")) {
      el.classList.toggle("stashed", stashed);
      link.dataset.act = stashed ? "open" : "min"; link.setAttribute("aria-expanded", String(!stashed));
      link.textContent = (stashed ? "Show" : "Hide") + " curated brainrot";
      tiles(); fitRows(); playAll(); driftGo();
      window.stemLayout?.();                                 // the notes under it re-fill now, before paint: the column keeps its height (W129 L4: no re-centred page)
      return;
    }
    el.classList.toggle("stashed", stashed); tiles(); playAll();
    const b = band(96);
    if (stashed) {
      const right = corner[1] === "r";
      el.classList.toggle("r", right);                       // v7: the tab's slice of video mirrors to the right edge
      tab.classList.toggle("r", right); tab.innerHTML = ico(right ? "i-prev" : "i-next");
      pin("b" + corner[1], 0, b.top, b.lift, animate);
      return;
    }
    duo.style.setProperty("--w", width() + "px");
    const w = width(), h = duo.getBoundingClientRect().height || (w * 9 / 16) * 2 + 8;
    const order = picked ? [corner] : [corner, ...["bl", "br", "tl", "tr"].filter(c => c !== corner)];
    const ok = order.map(c => spot(c, w, h)).find(p => picked || !covers(p.x, p.y, w, h));
    if (!ok) { stashed = true; place(animate); return; }
    pin(ok.c, G, b.top, band(h).lift, animate);
  }
  /* show it only where it belongs: a sugar question with its layer, no pad page / keyboard / open code bar, not hidden this session */
  function sync() {
    const want = !NOROT.matches && !!(window.stemBrainrotWanted && window.stemBrainrotWanted()) && !off()
      && !root.classList.contains("mt") && !root.classList.contains("swap") && !root.classList.contains("bar-open")
      && !root.classList.contains("dock-away")
      && !(root.classList.contains("dock-bottom") && document.querySelector("#q input:focus"));   // a software keyboard (app.js dockMQ: phone width or touch) only: on desktop the docked corner stays (W91, Tony Oct 26)
    if (want && !el) build();
    if (!el) return;
    const warm = !NOROT.matches && !want && !!(window.stemBrainrotWarm && window.stemBrainrotWarm()) && !off();
    on = want;
    el.hidden = !want && !warm;                              // diet / hidden for the session: gone
    playAll();   // ICK5-NOROT, a folded dock, a parked dock: every live player pauses; shown and unfolded: they play again
    el.classList.toggle("parked", warm);                     // sugar, just not now (pad page, keyboard...): off screen, still buffering
    el.inert = warm; el.setAttribute("aria-hidden", String(warm));
    if (want) requestAnimationFrame(() => place(false));
  }
  /* sugar: build the players off screen as soon as the page is idle, so the first question doesn't wait for YouTube. The preconnects
     live here (not in index.html), so a slow link never opens a connection to YouTube */
  function warmUp() {
    if (NOROT.matches || el || !(window.stemBrainrotWarm && window.stemBrainrotWarm()) || off()) return;   // ICK5-NOROT: a phone builds nothing and opens no connection
    for (const href of ["https://www.youtube-nocookie.com", "https://i.ytimg.com", "https://www.youtube.com"])
      document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href }));
    build(); sync();
  }
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200));
  addEventListener("load", () => idle(warmUp, { timeout: 3000 }));
  /* app.js clPlace(): Cluck's sheet opened or shut; the players stay, the sheet takes the room under them (app.css #work.cl-on) */
  function sheet() { if (on) place(false); }
  /* Tony, Nov 3: "when Cluck starts to generate, collapse the brainrot": app.js calls it as a Cluck stream starts. Docked (desktop) only: it
     folds as the "Hide curated brainrot" link does (the student's own fold, so nothing opens it again but that link); the box below takes the column */
  function fold() { if (!el || !on || stashed || !el.classList.contains("docked")) return; stashed = userMin = true; place(); }
  window.stemBrainrot = { sync, warmUp, sheet, fold, cats: CATS, forget: () => { lastFocus = null; } };   // forget: shell.js NO-KB (no keyboard = focus is nowhere)
  addEventListener("resize", () => { if (on) place(false); });
  NOROT.addEventListener("change", () => { if (window.stemBrainrot) sync(); });   // ICK5-NOROT: crossing 900 live hides the dock (and pauses it) or brings it back
  document.addEventListener("focusin", () => setTimeout(sync, 0));
  document.addEventListener("focusout", () => setTimeout(sync, 0));
})();
