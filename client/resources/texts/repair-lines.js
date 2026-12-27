/* C2 Repair ladder (brain design-round-66 DESIGN-v3 §3, v2 §B): the fixed lines repair.js shows around an authored ladder. Data only;
   repair.js reads window.__stemRepairLines, nothing else does. An authored step's own `miss` line wins over `miss` here.
   Rules: Cluck asks, never tells; no answer, no number, no digit; no guilt; one line at 360 px.
   Tony's own words win over these rules (TONY-DECISIONS #32 + #36 Copy Swipe 2): intro.repair, miss, later, done, hint.
   #36 shape (additive: every key an older repair.js reads keeps its string type):
   doneBy = { L1, L2, L3, tail }: repair.js shows doneBy[level] + doneBy.tail (L1 no wrong try, L2 a wrong try but the answer
   never revealed, L3 the answer revealed / full card); `done` = L1 + tail for a repair.js without doneBy.
   hintBy = { far: [..], two, three: [..] }: welcome wrong tap n per item, n=1 far[random], n=2 two, n>=3 three[random];
   `hint` = far[0] for a repair.js without hintBy.
   Cut: intro.repairMany (intro.repair covers both); intro.full and auto are "" (no line; an auto-filled step changes its
   number badge instead). */
window.__stemRepairLines = {
  /* the card's opening line, by variant (repair = a slip family was found or not; alt = after a twin miss; full = the bottom-out) */
  intro: {
    /* One short intro line per variant; a leading *...* remains available for legacy italic asides. */
    repair: "Quack, let's fix it!",
    fallback: "Quack, one step at a time.",
    proof: "Quack, let's prove it!",   // a generated proof ladder (STEM_PROOF_LADDER; app.js genLadder)
    alt: "Quack, try another path!",
    welcome: "Ready to waddle?",     // topic-neutral (Tony, vet w-4): it opens any bank's welcome item
    full: ""                                       // cut (#36): no intro line on the full card
  },
  miss: "Whoops! Let's try again.",               // a wrong step try (repair / alt): the default miss line
  hint: "Good attempt, but keep trying!",          // a wrong tap in welcome (= hintBy.far[0]): a hint, never a red state
  hintBy: {                                        // the same, by try number
    far: [
      "Good attempt, but keep trying!",
      "That's not it (╥﹏╥) Keep calm and carry on!",   // kaomoji: Tony OK'd, Oct 26
      "First time?"
    ],
    two: "Two tries is normal. Two tries, never too much. (ง •̀_•́)ง",   // kaomoji: Tony OK'd, Oct 26
    three: ["Third time's the charm.", "Who says three failures are bad?"]
  },
  auto: "",                                        // cut (#36): 2 wrong tries fill the step in, no line
  why: "Why is that?",                                     // a why without its own question
  done: "You did perfectly! Now, try a similar one, QUAAACK—",   // = doneBy.L1 + doneBy.tail
  doneBy: {                                        // by level, then the tail
    L1: "You did perfectly!",
    L2: "Way to hang in!",
    L3: "You'll master it soon!",
    tail: " Now, try a similar one, QUAAACK—"
  },
  later: "This can wait!",                         // full: under the worked solution
  check: "Check",
  next: "Next",
  skip: "Skip for now",
  say: {                                           // the step page's one verdict line (ui-v7, STEPS-SPEC section 4; Claude's drafts, seen by Tony in the mock)
    fix: "Fix step", step: "Step", fill: "fill the gap", pick: "pick one", type: "type it", reason: "pick the reason", answer: "pick the answer",
    other: "Tap the other.", another: "Pick another one.", yes: "Yes!", now: "Now", next: "Next,", lastOne: "Last one,", nextStep: "Next step:",
    shown: "Here is the answer.", earned: "You got it right.", read: "Read the lines once. It comes back later, QUACK.", skip: "Skip"
  },
  held: {                                          // a 2nd miss waits (TQ-E7ADC4, TQ-D744A2): Claude's drafts, seen by Tony in the mock, not yet approved one by one
    notQuite: "Not quite.",                        // the guided start's one wrong final answer
    notThatEither: "Not that one either.",
    green: "The green one is right.",
    answerIs: "The answer is {x}.",                // {x} = the answer's display string
    nextStep: "Next step",
    seeFull: "See the full answer",                // last step
    goOn: "Go on",                                 // last step, no key to show
    nextQuestion: "Next question"
  }
};
