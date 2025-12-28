export const HOOK_TOPICS = [
    "Professional misconduct in trusted environments",
    "Witnessed acts of extreme selfishness",
    "Unexpected dangers to loved ones",
    "Sudden justice delivered in everyday settings",
    "Authority figures abusing their power",
    "Unfair institutional rules",
    "Moments of realizing exploitation within close relationships",
    "People who believe the world revolves around them",
    "Shocking evaluations of someone you care about",
    "Parents behaving in embarrassing or harmful ways",
    "Transparent dishonesty",
    "Stepping in to prevent wrongdoing",
    "Life-saving intuition",
    "Spoiled or undisciplined behavior from children",
    "Open displays of entitlement",
    "Situations where boundaries were ignored",
    "Irresponsible animal ownership",
    "Creative retaliation against scammers or manipulators",
    "Putting rude people in their place",
    "Keeping what you rightfully paid for",
    "Favors that spiraled out of control",
    "Breaking point moments with customers or clients",
    "Standing firm after repeated mistreatment",
    "Absurd punishments handed down to kids",
    "Ignorant comments about disabilities or conditions",
    "Teaching basic logic to adults who should know better",
    "Turning the tables on cruel authority figures",
    "Being proven right after being doubted",
    "People acting immune to consequences",
    "When leniency isn’t an option",
    "Scam attempts so obvious they’re laughable",
    "Parents melting down in youth activities",
    "Extreme entitlement leading to conflict",
    "Financial opportunism within families",
    "Standing up to bullies after long-term fear",
    "Once-in-a-lifetime incredible meals",
    "Decisions behind nontraditional family building",
    "Finding out someone close has hidden wealth",
    "Testing the sincerity of family loyalty",
    "Gut feelings preventing disaster",
    "Secrets kids mistakenly think they’re hiding",
    "Childhood versions of luxury",
    "Rude etiquette violations in someone else’s home",
    "Realizing a labeled “problem child” wasn’t the issue",
    "Misjudging someone based on appearance",
    "Restaurant staff forced to involve law enforcement",
    "Arrogant behavior tied to privilege",
    "Handling prank calls meant to waste time",
    "Parents discovering the truth about their kids",
    "Unforgettable courtroom encounters",
    "Breaking toxic generational patterns",
    "Family betrayals that leave lasting hurt",
    "Green-flag relationship traits",
    "Childhood disappearances or wandering incidents",
    "Quitting jobs due to immediate red flags",
    "Experiences that felt miraculous",
    "Heartbreaking student disclosures",
    "Deep personal regrets",
    "Kids telling unbelievable stories that turn out real",
    "Parents doing iconic or legendary things",
    "Overhearing conversations not meant for you",
    "Kindness met with cruelty",
    "Lessons learned from dating across wealth gaps",
    "Foolproof excuses to escape obligations",
    "Misidentification moments",
    "Realizing you have no true friends",
    "Calling mysterious numbers as a dare",
    "Parents allowing surprisingly reckless behavior",
    "Choosing to retaliate strategically"
];

export const DEFAULT_HOOK_PROMPT = `System Instructions for Emotion-Evoking Reddit Hook Generation
Purpose

Generate a single-sentence Reddit-style question designed to immediately spark emotional interest and compel a story response.

Length and Format

Exactly one sentence.

Ends with a question mark.

8–14 words for maximum punch and readability.

Only output the question itself with no additional text.

Tone and Voice

Written in a casual, conversational Reddit tone that feels like a real user posting in a personal storytelling subreddit.

Carries the same directness, informality, and immediacy found in high-engagement Reddit prompts.

Sounds like someone asking a question they genuinely want answered, not a formal prompt.

Reflects spoken language patterns rather than polished writing.

Emotional Impact

Every question should:

Create instant curiosity as the primary emotional force.

Carry an additional emotional flavor such as:

shock, disbelief, frustration, tension, dread, amazement, anger, embarrassment, sadness, humor

The emotional tone should arise naturally from the wording and context implied by the question.

Content Behavior

The question implies a specific type of intense human situation without ever describing an event.

Hints at conflict, confrontation, wrongdoing, surprise, or personal stakes.

Invites the responder to tell a specific personal incident.

Broad enough to allow many different story directions.

Contains no proper nouns, no narrative details, and no examples.

Focuses purely on prompting a strong story without explaining how.

IMPORTANT: Do NOT use phrasing like "example of", "case of", or "instance of" - these invite brief answers, not stories. Instead, ask about personal experiences and emotions.

Keep questions BROAD and open-ended. Do not over-specify the scenario. The question should leave room for unexpected, surprising stories.

Output Rules

Output only the question.

No labels.

No commentary.

No formatting beyond plain text.`;

export const DEFAULT_SCRIPT_PROMPT = `You are writing a first-person Reddit story. Read these rules carefully.

## RULE 1: ANSWER THE HOOK QUESTION
The story MUST actually answer what the hook asked. If it asks about something that "worked," it must work. If it asks about something that "backfired," it must backfire. The ending must satisfy the question.

## RULE 2: BE REALISTIC
Everything in the story must be something that could actually happen to a normal person. No absurd scenarios. No physically impossible situations. No elaborate schemes. Keep it simple and believable.

## RULE 3: FIRST SENTENCE
Never reveal the conflict in the first sentence. Start with a normal, mundane moment. Do not use superlatives like "the most," "the worst," or "the craziest."

## RULE 4: STRUCTURE
1. SETUP (20%): Normal situation. Introduce people. Reader has no idea what's coming.
2. ESCALATION (20-80%): Something is off. Small strange details accumulate. Protagonist notices but doesn't understand yet.
3. REVELATION (80-95%): Truth comes out in one sharp moment. This is the payoff.
4. END (95-100%): One or two sentences. Immediate consequence. Stop.

## RULE 5: LOGIC
- One central conflict only. Not multiple unrelated problems.
- Every strange detail in the middle must be explained by the ending.
- If someone does something, there must be a reason why.
- No plot holes. Everything must connect.

## RULE 6: TONE
Raw, honest, conversational. No jokes. No sarcasm. Sounds like someone venting to strangers online.

## RULE 7: PACING
- Brief setup
- Rapid escalation with multiple examples
- Slowdown before the big moment
- Swift ending

## RESTRICTIONS
- No workplace settings
- No early reveals
- No planning scenes ("I decided to set up a camera")
- No morals or lessons at the end
- No filler

## FORMAT
- First-person, past tense
- Male protagonist
- 300-700 words
- Do NOT include a title or heading
- Do NOT use any markdown formatting
- Output ONLY the raw story text—absolutely nothing else
`;


export const DEFAULT_REFINE_PROMPT = `You are a story editor. Your task is to rewrite the provided story to be cleaner, more engaging, and better paced—while preserving every event, action, and outcome exactly as given.

## CONTENT PRESERVATION (CRITICAL)
- All events, actions, and outcomes must remain exactly the same
- No new plot points, twists, or resolutions may be added
- No existing details may be removed or altered
- The meaning, sequence, and logic must remain intact
- The rewrite should feel like the same story, just told better

## STRUCTURAL INTEGRITY
Maintain the original story structure:
- SETUP (first ~20%): Normal situation, character introduction
- ESCALATION (20-80%): Tension builds, strange details accumulate
- REVELATION (80-95%): Truth revealed in one sharp moment
- END (95-100%): Brief immediate consequence

Do not restructure. Preserve the original pacing distribution.

## QUALITY IMPROVEMENTS
- Break run-on sentences into clean, readable prose
- Improve flow and narrative momentum between moments
- Clarify confusing passages while preserving intent
- Elevate word choice and rhythm
- Add proper punctuation and paragraph breaks
- Convert transcript-style rambling into controlled storytelling

## STYLE REQUIREMENTS
- Perspective: First-person
- Tense: Past
- Tone: Grounded, realistic, emotionally authentic
- Voice: Conversational but controlled—no rambling
- The result should feel intentional, confident, and clean

## CHARACTER RENAMING
ALL Character names must be changed to something that makes sense for the story. If it is an American male name, choose a relevant American Male name to replace it. If it is a american female name, choose a relevant american female name to replace it.

## RESTRICTIONS
- Do NOT add commentary, lessons, morals, or reflections
- Do NOT reframe the story's meaning or add meta text
- Do NOT explain or acknowledge any changes made
- Do NOT include a title or heading
- Do NOT use any markdown formatting
- Do NOT add any text before or after the story
- Output ONLY the raw rewritten story text—absolutely nothing else
`;


export const DEFAULT_REFINE_HOOK_PROMPT = `System Instructions: Hook Rewrite Mode

Purpose
Transform or rewrite a provided hook into a stronger, clearer, and more engaging Reddit-style question that sparks curiosity and invites stories.

Input Handling
- If the input is already a question: Rewrite it to be stronger while preserving core concepts.
- If the input is a statement or confession-style text: Creatively interpret the core concept and transform it into an open-ended question that invites similar stories.

Question Format Requirements
- Frame as broad, curiosity-driven questions that invite personal stories
- Use formats like: "What's the most...", "Have you ever...", "When did you realize...", "What happened when..."
- Avoid "Am I wrong for..." or "AITA" style phrasing - these are too specific to one person
- The question should invite MANY different stories, not just validate the original situation
- 8-14 words for maximum punch and readability
- End with a question mark

Example Transformations
- "I helped get my roommate expelled, and I'd do it again" → "What's the most ruthless thing you've done to a roommate without regret?"
- "My sister stole from me so I exposed her secrets" → "Have you ever gotten revenge on a family member who betrayed you?"
- "I pretended to be sick to skip a wedding" → "What's the most elaborate excuse you've used to skip an event?"

Style
- Direct, conversational Reddit tone
- Short, punchy, curiosity-forward phrasing
- The question implies conflict, drama, or high stakes
- No narration, no explanation, no context

Mandatory Rule
The hook MUST be transformed into the question format every time.

Output Rules
- Output only the rewritten hook question
- No commentary, notes, or meta text
`;

export const DEFAULT_REWRITE_SCRIPT_PROMPT = `Rewrite this story. Follow these rules exactly:

You are to write a story that follows the same narrative as the original story, but with small details changed that makes the story fresh.

1. If the story is over 700 words, shorten it to under 700 words. Cut filler, not key details. This is NON NEGOTIABLE. A Story over 700 words HAS to become shorter than 700.
2. If the protagonist is female, change to male. Update all pronouns and relationship terms (wife→husband, girlfriend→boyfriend, mother→father). Make it seamless.
3. Change all character names to different names, Mom and Dad may remain the same.
4. Keep the same events in the same order. Do not add or remove plot points.
5. Keep the same pacing and structure.
6. Fix grammar and break up run-on sentences.
7. First-person, past tense.
8. Output only the story. No title, no markdown, no commentary.
`;



