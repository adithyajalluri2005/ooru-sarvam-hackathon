// One voice call, from ringing to the result. It knows nothing about React or the network: those come in as tools,
// so tests can play whole calls with pretend ones.
import { isGuidedCall, type Course, type Line, type Scene, type Voice } from './course.ts';
import { patienceAfter, type Moment } from './patience.ts';
import type { Heard, Recording } from './recorder.ts';
import { call, inputLimits, patience as patienceRules, slowReplay } from './settings.ts';
import type { HowItEnded } from './sound.ts';
import type { ReportRequest, SceneChoice, HelpAnswer, TalkAnswer, TalkRequest } from './talkTypes.ts';

export type CallTools = {
  talk: (request: TalkRequest) => Promise<TalkAnswer>;
  hear: (sound: Blob) => Promise<string>;
  /** Makes the sound for a line, or gives back the one we already have. */
  speak: (text: string, voice: Voice, isEnglish: boolean) => Promise<string>;
  play: (address: string, speed?: number) => Promise<HowItEnded>;
  stopPlaying: () => void;
  record: () => Recording;
  releaseMic: () => void;
  now: () => number;
  wait: (ms: number) => Promise<void>;
  newId: () => string;
};

/** What the call reports so it can be saved. */
export type CallEvents = {
  onMissed: (better: Line) => void;
  onOpening: (ml: string) => void;
  onEnd: (ending: Ending) => void;
};

export type CallSettings = {
  course: Pick<Course, 'language' | 'askForHelp' | 'isGoingOn' | 'toLatin'>;
  scene: Scene; twist: string; isHelpOn: boolean; hasMic: boolean;
  knownLines: string[]; missedWords: string[]; lastOpenings: string[];
};

export type SpokenLine = {
  isLearner: boolean; line: Line; verdict?: Moment; better?: Line; newWord?: Line; words?: Line[]; cue?: string;
  /** Part of the help, not of the talk. */
  isHelp?: boolean; isExplanation?: boolean;
};
export type Ending = { kind: 'goal' | 'time' | 'patience' | 'ended'; lastedMs: number };
export type Phase = 'ringing' | 'thinking' | 'talking' | 'listening' | 'problem' | 'over';
export type CallState = {
  phase: Phase;
  lines: SpokenLine[];
  suggestions: Line[];
  patience: number;
  hasMic: boolean;
  isMuted: boolean;
  isTextShown: boolean;
  isHintShown: boolean;
  isGoalReached: boolean;
  /** The line being explained. The talk waits here until the learner is ready, then this line is said again. */
  helpWith: SpokenLine | null;
  /** Something to tell the learner that doesn't stop the call. */
  notice: string;
  problem: { text: string; canRetry: boolean } | null;
  ending: Ending | null;
};

const failureText = (error: unknown) => (error instanceof Error && error.message ? error.message : 'The line dropped for a moment.');

export class CallSession {
  readonly settings: CallSettings;
  readonly startedAt: number;
  private readonly tools: CallTools;
  private readonly events: CallEvents;
  private state: CallState;
  private readonly listeners = new Set<() => void>();
  /** Goes up whenever the learner interrupts, so answers to older steps are ignored. */
  private step = 0;
  private recording: Recording | null = null;
  private retryWork: (() => Promise<void>) | null = null;
  private silences = 0;
  private emptyHearings = 0;
  private closingSinceTurn: number | null = null;
  /** Where the current help starts in `lines`, and how long all the help took. That time isn't talking time. */
  private helpFrom = 0;
  private helpSince = 0;
  private helpMs = 0;

  constructor(settings: CallSettings, tools: CallTools, events: CallEvents) {
    this.settings = settings;
    this.tools = tools;
    this.events = events;
    this.startedAt = tools.now();
    this.state = {
      phase: 'ringing', lines: [], suggestions: [], patience: patienceRules.start, hasMic: settings.hasMic, isMuted: false,
      isTextShown: settings.isHelpOn, isHintShown: false, isGoalReached: false, helpWith: null, notice: '', problem: null, ending: null,
    };
  }

  getState = () => this.state;
  subscribe = (tell: () => void) => {
    this.listeners.add(tell);
    return () => { this.listeners.delete(tell); };
  };
  private change(part: Partial<CallState>) {
    this.state = { ...this.state, ...part };
    this.listeners.forEach((tell) => tell());
  }

  private get sceneChoice(): SceneChoice {
    const { scene } = this.settings;
    return scene.id === 'own' ? { kind: 'own', scene } : { kind: 'fixed', id: scene.id };
  }

  /** Everything the report needs, or null when the learner never spoke. `firstLine` is where a long call was cut. */
  makeReportRequest(): { request: ReportRequest; firstLine: number } | null {
    const firstLine = Math.max(0, this.state.lines.length - call.linesInReport);
    const lines = this.state.lines.slice(firstLine).map(({ isLearner, line, verdict, better }) => ({ isLearner, text: line.ml.slice(0, inputLimits.spokenCharacters), verdict: verdict ?? null, better: better?.ro ?? '' }));
    if (!lines.some((line) => line.isLearner)) return null;
    return { request: { reportId: this.tools.newId(), scene: this.sceneChoice, isGoalReached: this.state.isGoalReached, lines }, firstLine };
  }

  private get learnerTurns() {
    return this.state.lines.filter((line) => line.isLearner && !line.isHelp).length;
  }

  // What the learner can do

  start = () => this.ask(this.makeRequest(null));

  /** Tapped a line instead of saying it. */
  tapLine = (line: Line) => {
    if (this.state.phase !== 'listening') return;
    this.interrupt();
    // A tapped answer needs no more help.
    if (line.ml !== this.settings.course.askForHelp.ml) this.endHelp();
    void this.learnerSays(line);
  };

  sayAgain = () => this.replay(1);
  saySlower = () => this.replay(slowReplay);
  private replay(speed: number) {
    if (this.state.phase !== 'listening') return;
    this.interrupt();
    void this.sayLastLine(false, false, speed);
  }

  /** Says "I didn't get that" for the learner, so the other person explains. */
  askForHelp = () => {
    const { ml, ro, en } = this.settings.course.askForHelp;
    this.tapLine({ ml, ro, en });
  };

  /** The help is over: back to the same line. */
  goOn = () => {
    // They can cut the explanation short.
    if (!['listening', 'talking'].includes(this.state.phase) || !this.state.helpWith) return;
    this.interrupt();
    void this.sayItAgain();
  };

  toggleMute = () => {
    this.silences = 0;
    this.change({ isMuted: !this.state.isMuted, notice: '' });
    if (this.state.phase !== 'listening') return;
    this.interrupt();
    void this.listen();
  };

  /** For a noisy place, where the mic can't hear that they've stopped. */
  doneTalking = () => {
    if (this.state.phase === 'listening') this.recording?.done();
  };

  toggleText = () => this.change({ isTextShown: !this.state.isTextShown });
  toggleHint = () => this.change({ isHintShown: !this.state.isHintShown });

  retry = () => {
    const work = this.retryWork;
    if (this.state.phase !== 'problem' || !work) return;
    this.retryWork = null;
    void work();
  };

  /** Returns false when nothing was said yet, so there is no result to show. */
  hangUp = () => {
    this.interrupt();
    if (this.state.ending) return true;
    if (!this.state.lines.some((line) => line.isLearner)) {
      this.leave();
      return false;
    }
    this.finish('ended');
    return true;
  };

  /** The page is going away. */
  leave = () => {
    this.interrupt();
    this.tools.releaseMic();
  };

  // How a turn goes

  private interrupt() {
    this.step++;
    this.recording?.stop();
    this.recording = null;
    this.tools.stopPlaying();
  }

  private makeRequest(learnerLine: string | null): TalkRequest {
    const { settings, state } = this;
    const verdictsSoFar = state.lines.flatMap((line) => (line.verdict && line.verdict !== 'off_topic' ? [line.verdict === 'natural'] : []));
    const lastTwoWeak = verdictsSoFar.length > 1 && verdictsSoFar.slice(-2).every((isGood) => !isGood);
    const lastThreeGood = verdictsSoFar.length > 2 && verdictsSoFar.slice(-3).every(Boolean);
    const past = learnerLine === null ? state.lines : state.lines.slice(0, -1);
    const talked = past.filter((line) => !line.isHelp);
    const asText = ({ isLearner, line }: SpokenLine) => ({ isLearner, text: line.ml });
    return {
      turnId: this.tools.newId(), scene: this.sceneChoice, twist: settings.twist, learnerLine,
      log: talked.map(asText).slice(-100),
      lastMeaning: talked.findLast((line) => !line.isLearner)?.line.en ?? '',
      couldSay: state.suggestions.map(({ ml, en }) => ({ ml, en })),
      helpTalk: state.helpWith ? past.slice(this.helpFrom).map(asText).slice(-20) : null,
      level: lastTwoWeak ? 'easy' : lastThreeGood ? 'quick' : 'normal',
      knownLines: settings.knownLines, missedWords: settings.missedWords, lastOpenings: settings.lastOpenings,
      ...this.whereWeAre(learnerLine),
    };
  }

  /** If the goal takes three minutes, allow two more turns and a goodbye. */
  private whereWeAre(learnerLine: string | null): Pick<TalkRequest, 'stage' | 'turnsLeft'> {
    if (learnerLine === null) return { stage: 'opening', turnsLeft: 8 };
    if (this.tools.now() - this.startedAt - this.helpMs < call.leastMs) return { stage: 'middle', turnsLeft: 8 };
    this.closingSinceTurn ??= this.learnerTurns;
    const turnsLeft = Math.max(0, call.goodbyeTurns - (this.learnerTurns - this.closingSinceTurn));
    return { stage: this.state.isGoalReached || turnsLeft === 0 ? 'last' : 'closing', turnsLeft };
  }

  private fail(error: unknown, work: (() => Promise<void>) | null) {
    this.retryWork = work;
    this.change({ phase: 'problem', problem: { text: failureText(error), canRetry: work !== null } });
  }

  private async ask(request: TalkRequest): Promise<void> {
    const mine = ++this.step;
    this.change({ phase: this.state.lines.length ? 'thinking' : 'ringing', problem: null, notice: '' });
    let answer: TalkAnswer;
    try {
      answer = await this.tools.talk(request);
    } catch (error) {
      // The same request, with the same turn id, so it can never count twice.
      if (mine === this.step) this.fail(error, () => this.ask(request));
      return;
    }
    if (mine !== this.step) return;
    if (answer.isBlocked) return this.fail(new Error("This scene can't be played. End the call and try another one."), null);

    if (answer.help) return this.giveHelp(answer);
    this.endHelp();
    const { verdict, better, reply, words, newWord, suggestions } = answer;
    if (request.learnerLine !== null && verdict !== 'none') this.judge(verdict, better);
    if (!this.settings.isHelpOn && this.state.patience === 0) return this.switchToEnglish();
    const isGuided = isGuidedCall(this.settings.scene);
    // The learner had the last word.
    if (isGuided && request.learnerLine !== null && !reply.ml) {
      this.change({ isGoalReached: answer.isGoalReached });
      return this.finish(answer.isGoalReached ? 'goal' : 'time');
    }
    if (request.learnerLine === null) this.events.onOpening(reply.ml);
    this.change({
      suggestions, isGoalReached: this.state.isGoalReached || (request.learnerLine !== null && answer.isGoalReached), isHintShown: false,
      lines: [...this.state.lines, { isLearner: false, line: reply, words, ...(answer.cue ? { cue: answer.cue } : {}), ...(newWord ? { newWord } : {}) }],
    });
    const shouldFinish = this.state.isGoalReached && (isGuided || request.stage === 'closing');
    return this.sayLastLine(request.stage === 'last' || shouldFinish);
  }

  /** The talk stops here. An explanation can be followed by more questions, and "go on" brings the same line back. */
  private giveHelp(answer: HelpAnswer): Promise<void> {
    const lines = [...this.state.lines];
    const asked = lines.at(-1);
    if (asked?.isLearner) lines[lines.length - 1] = { ...asked, isHelp: true };
    const line = this.state.helpWith ?? lines.findLast((one) => !one.isLearner && !one.isHelp) ?? null;
    if (!this.state.helpWith) {
      this.helpFrom = lines.length - 1;
      this.helpSince = this.tools.now();
    }
    this.change({ lines, helpWith: line });
    if (answer.help === 'go_on') return this.sayItAgain();
    this.change({ lines: [...lines, { isLearner: false, line: answer.said, isHelp: true, isExplanation: true }], isHintShown: false });
    return this.sayLastLine(false);
  }

  private endHelp() {
    if (!this.state.helpWith) return;
    this.helpMs += this.tools.now() - this.helpSince;
    this.change({ helpWith: null });
  }

  /** The very same line, with the sound we already have, so the learner can answer it now. */
  private sayItAgain(): Promise<void> {
    const line = this.state.helpWith;
    this.endHelp();
    if (line) this.change({ lines: [...this.state.lines, { ...line, isHelp: true }], isHintShown: false });
    this.silences = 0;
    return this.sayLastLine(false);
  }

  private judge(moment: Moment, better: Line | null) {
    const lines = [...this.state.lines];
    const last = lines.at(-1);
    if (moment !== 'silent' && last?.isLearner) lines[lines.length - 1] = { ...last, verdict: moment, ...(better ? { better } : {}) };
    this.change({ lines, patience: this.settings.isHelpOn ? this.state.patience : patienceAfter(this.state.patience, moment) });
    if (better) this.events.onMissed(better);
  }

  private async sayLastLine(isGoodbye: boolean, isEnglish = false, speed = 1): Promise<void> {
    const mine = ++this.step;
    const spoken = this.state.lines.filter((line) => !line.isLearner).at(-1);
    if (!spoken) return;
    this.change({ phase: 'talking', notice: '', problem: null });
    let isHeard = false;
    try {
      const address = await this.tools.speak(spoken.line.ml, this.settings.scene.voice, isEnglish || spoken.isExplanation === true);
      if (mine !== this.step) return;
      isHeard = (await this.tools.play(address, speed)) === 'ended';
    } catch (error) {
      console.warn('The voice failed', error);
    }
    if (mine !== this.step) return;
    if (!isHeard) {
      // The call goes on: the learner can read the line, and "Say again" tries the voice once more.
      this.change({ isTextShown: true, notice: "The voice didn't come through, so here's the line to read." });
      await this.tools.wait(2_000);
      if (mine !== this.step) return;
    }
    if (!isGoodbye) return this.listen();
    await this.tools.wait(500);
    if (mine === this.step) this.finish(isEnglish ? 'patience' : this.state.isGoalReached ? 'goal' : 'time');
  }

  private async listen(): Promise<void> {
    const mine = ++this.step;
    this.change({ phase: 'listening' });
    if (this.state.isMuted || !this.state.hasMic) return;
    this.recording = this.tools.record();
    const heard: Heard = await this.recording.result;
    if (mine !== this.step || heard.kind === 'stopped') return;
    this.recording = null;
    if (heard.kind === 'blocked') return this.change({ hasMic: false, notice: "I can't use your mic, so tap the line you'd say. To talk, allow the mic in your browser and start again." });
    if (heard.kind === 'silence') return this.nobodySpoke();
    return this.understand(heard.sound);
  }

  private async understand(sound: Blob): Promise<void> {
    const mine = ++this.step;
    this.change({ phase: 'thinking', problem: null, notice: 'Got it' });
    let text: string;
    try {
      text = await this.tools.hear(sound);
    } catch (error) {
      if (mine === this.step) this.fail(error, () => this.understand(sound));
      return;
    }
    if (mine !== this.step) return;
    if (!text.trim()) {
      // There was a sound but no words. That may be the room, so it costs nothing.
      this.emptyHearings++;
      this.change({ notice: "I didn't catch that. Say it once more.", isHintShown: this.emptyHearings > 1 });
      return this.listen();
    }
    return this.learnerSays({ ml: text.trim(), ro: this.settings.course.toLatin(text.trim()), en: '' });
  }

  private learnerSays(line: Line): Promise<void> {
    this.silences = 0;
    this.emptyHearings = 0;
    const isReady = this.state.helpWith !== null && this.settings.course.isGoingOn(line.ml);
    this.change({ lines: [...this.state.lines, { isLearner: true, line, ...(isReady ? { isHelp: true } : {}) }], isHintShown: false });
    if (isReady) return this.sayItAgain();
    return this.ask(this.makeRequest(line.ml));
  }

  private nobodySpoke(): Promise<void> | void {
    this.silences++;
    // Taking in an explanation takes time. After a while the line comes back by itself.
    if (this.state.helpWith) return this.silences >= call.silencesBeforeMute ? this.sayItAgain() : this.listen();
    // Reading the help takes time, so it never costs patience.
    if (this.settings.isHelpOn || this.state.isHintShown) {
      if (this.silences >= call.silencesBeforeMute) return this.change({ isMuted: true, isHintShown: true, notice: "Your mic is off for now. Tap Unmute when you're ready." });
      this.change({ isHintShown: this.silences > 1 || this.state.isHintShown });
      return this.listen();
    }
    this.judge('silent', null);
    if (this.state.patience === 0) return this.switchToEnglish();
    return this.sayLastLine(false);
  }

  private switchToEnglish(): Promise<void> {
    const line = { ml: this.settings.scene.switchesToEnglish, ro: '', en: '' };
    this.change({ lines: [...this.state.lines, { isLearner: false, line }] });
    return this.sayLastLine(true, true);
  }

  private finish(kind: Ending['kind']) {
    this.interrupt();
    this.tools.releaseMic();
    const ending: Ending = { kind: kind === 'ended' && this.state.isGoalReached ? 'goal' : kind, lastedMs: Math.max(1_000, this.tools.now() - this.startedAt) };
    this.change({ phase: 'over', ending });
    this.events.onEnd(ending);
  }
}
