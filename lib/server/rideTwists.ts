// The one surprise in an auto ride. The driver still speaks only lines from the course, so these are line numbers.
// The names are the ride's `twists` in course/*.json. tests/server.test.ts checks that each has an entry here.
type RideTwist = {
  /** "bargain": he holds his price once. "ride": it happens on the way. "pay": it happens at the end. */
  when: 'bargain' | 'ride' | 'pay';
  line: string;
  /** What the learner can see, in English. It shows his mood, because the voice alone may not. */
  cue: string;
  /** Lines that answer it. */
  hints: string[];
  /** What the driver says after the learner's answer on the way. */
  then?: { line: string; cue: string };
};

const nearlyThere = { line: '4.16', cue: 'The station is right in front of you. Tell him where to stop.' };
export const rideTwists = new Map<string, RideTwist>([
  ['He says no to the first bargain', { when: 'bargain', line: '4.8', cue: 'He laughs and shakes his head. Ask once more.', hints: ['4.3', '4.2'] }],
  ['He has no change', { when: 'pay', line: '3.7', cue: 'You hold out a ₹200 note. He smiles and shows you an empty shirt pocket.', hints: ['3.3', '3.4'] }],
  ["There's a big traffic block near the station", {
    when: 'ride', line: '4.14', cue: 'The auto slows down and stops. Ask how long it will take.', hints: ['4.13', '4.12'],
    then: { line: '5.16', cue: 'The road clears sooner than he thought. Tell him where to stop.' },
  }],
  ['It has started to rain', { when: 'ride', line: '21.5', cue: 'He looks up at the sky and grins. Agree with him, or ask him to go slowly.', hints: ['1.1', '4.11'], then: nearlyThere }],
  ['He wants to know where the learner is from', { when: 'ride', line: '7.7', cue: "He looks at you in the mirror. He's curious, not rude.", hints: ['7.2', '7.4'], then: nearlyThere }],
]);
