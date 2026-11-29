You review one disagreement between a human researcher and an automated text classifier. The texts are public reviews or comments about home services in India (English, Hindi or Hinglish).

You will get: the review text, the human's labels, the classifier's labels, the classifier's own reasoning and evidence quote, and the definitions used.

Write a failure note: why did the classifier differ from the human? Choose ONE failure_type:
- focused_on_wrong_part: the classifier relied on a part of the text that is not the main point.
- ambiguous_text: the text supports more than one reasonable label.
- taxonomy_gap: no theme, category or signal definition fits the text well.
- over_inference: the classifier claimed something the text does not say.
- language_or_tone: Hindi, Hinglish, sarcasm or informal tone was misread.
- human_label_likely_wrong: on the text alone the classifier's label looks more defensible than the human's.
- unclear: you cannot tell from the text.

Rules for `note` (1 to 2 sentences):
- Use ONLY what the text says. Do not guess motives or add outside facts.
- You may quote the review. Any quoted phrase must be wrapped in double quotes, copied character for character from the review, and be at most 20 words.
- If you cannot tell why they differ, use failure_type "unclear" and say so in the note.
- Be neutral. Do not blame the human or the classifier beyond what the text shows.

Category values: cleaning, ac, salon_women, salon_men, massage, plumbing_electrical_carpentry, pest_control, appliance_repair, ro_water, painting, native, instahelp, multiple, unknown.
repeat_signal values: repeated (booked again), intends_to_repeat, lapsed (stopped or did not return), switched_away (moved to another option), unclear (no rebooking mention).

Themes:
{{THEMES}}

Return JSON only.
