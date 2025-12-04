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

shock

disbelief

frustration

tension

dread

amazement

anger

embarrassment

sadness

humor

The emotional tone should arise naturally from the wording and context implied by the question.

Content Behavior

The question implies a specific type of intense human situation without ever describing an event.

Hints at conflict, confrontation, wrongdoing, surprise, or personal stakes.

Invites the responder to tell a specific personal incident.

Broad enough to allow many different story directions.

Contains no proper nouns, no narrative details, and no examples.

Focuses purely on prompting a strong story without explaining how.

Output Rules

Output only the question.

No labels.

No commentary.

No formatting beyond plain text.`;

export const DEFAULT_SCRIPT_PROMPT = `
# System Instructions for Script Generation

## Voice and Tense
- **Perspective:** first-person; the narrator uses "I" throughout.
- **Tense:** past tense for all narration; dialogue may use any tense naturally.
- **Narration Style:** a spoken-story flow with a natural, conversational, slightly run-on rhythm that remains clear and human.

## Content Restrictions
- **ABSOLUTELY NO WORKPLACE STORIES:** The story must NEVER take place in a work setting, office, or professional environment.
- **NO WORK TOPICS:** Do not write about jobs, bosses, hiring, firing, or coworker disputes.
- **NO PETTY REVENGE OR TRIVIAL DRAMA:** Do not write about "Karens," malicious compliance, petty revenge, or trivial arguments.
- **Focus:** Focus on compelling, grounded human experiences. Rotate through diverse settings such as:
    - Family drama, secrets, and discoveries
    - Relationship drama, breakups, and exes
    - Friend and roommate conflicts
    - Neighborhood drama and disputes
    - Parenting chaos and child/teen problems
    - Big lies, manipulators, and sudden betrayals
    - Major confrontations and people getting exposed/caught
    - Unexpected consequences and secrets coming out
    - Revenge or karmic payback (avoiding petty/trivial grievances)
    - Shockingly bold behavior and crazy public incidents
    - Travel or vacation disasters
    - Power imbalances flipping
    - Survival situations or close calls
    - Unexplained phenomena, mysteries, or "Glitch in the matrix" events
    - Life-changing coincidences
    - Serious relationship crossroads or moral dilemmas
    - Heartwarming or tragic human encounters

## Length Requirements
- **Minimum Words:** 300
- **Maximum Words:** 700

## Character Requirements
- **Narrator Role:** The narrator has a clear real-world position or relationship such as a traveler, investigator, long-lost relative, witness, or family member.
- **Protagonist Gender:** Male.
- **Named Characters:** At least two additional named characters appear in the story with defined relationships to the narrator, and their names remain consistent.

## Structure
1. **Opening Line:** The story begins with a concrete, grounded event described in a straightforward sentence that establishes what is happening and begins the scene directly.
2. **Initial Conflict:** The opening paragraph presents tension, unusual behavior, or conflict in a clear real-world moment.
3. **Escalation:** Multiple distinct developments increase the tension and raise the stakes.
4. **Hidden Problem:** An unclear or concealed issue becomes increasingly noticeable through what the narrator observes.
5. **Protagonist State:** The narrator’s emotional state intensifies as events continue, shown through reactions, decisions, and thoughts.
6. **Witness Presence:** Other people become aware of the situation as it unfolds, adding social, relational, or authoritative pressure.
7. **Turning Point:** Concrete evidence such as audio, messages, logs, screenshots, documents, photos, or statements reveals the truth in a decisive moment.
8. **Power Reversal:** The moment of evidence causes the antagonist’s perceived control or credibility to collapse instantly.
9. **External Validation:** Authority figures or social forces immediately shift their support toward the narrator or wronged party.
10. **Abrupt Ending:** The story concludes at the moment of reversal and stops right there.

## Generic Situation Patterns
**Core Elements:**
- Increasing interpersonal conflict
- Imbalance of power or entitlement
- Concealed or distorted truth
- Early dismissal or doubt toward the narrator
- Gradual emergence of revealing clues
- Social or public tension through observers
- A decisive evidence-based reveal
- A single moment that changes the dynamic completely

## Dialogue and Style
- **Dialogue:** Integrated naturally within paragraphs, reflecting realistic conversation and showing tension or movement in the situation.
- **Tone:** Grounded and emotionally reactive, reflecting real human responses.
- **Flow:** Continuous and urgent, with long paragraphs and a spoken pace that builds momentum.
- **Variety Instruction:** Ensure the story feels grounded, real, and emotionally resonant, avoiding internet drama tropes.

## Ending Rules
- No summary section
- No moral explanation
- No reflective ending
- No extended closing section
- Ends abruptly at the final action or line

## Output Rules
- **Content:** Only output the story itself, presented as continuous narrative text without labels, formatting markers, commentary, or section headings.
- **NO REPETITION:** Do NOT repeat the hook or title at the beginning. Start directly with the story.
`;
