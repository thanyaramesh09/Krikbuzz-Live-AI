import type { BallMessage, CommentaryLang } from './types';

export interface UiStrings {
  navFeed: string;
  navStadium: string;
  navPredict: string;
  navChat: string;
  navAsk: string;
  navStats: string;
  signIn: string;
  light: string;
  dark: string;
  lowData: string;
  on: string;
  off: string;
  controlMetrics: string;
  live: string;
  offline: string;
  reconnecting: string;
  held: string;
  holdBtn: string;
  resumeLiveBtn: string;
  onStrike: string;
  nonStriker: string;
  bowling: string;
  winEstimate: string;
  recent: string;
  target: string;
  extras: string;
  foursSixes: string;
  crr: string;
  rrr: string;
  catchMeUp: string;
  summarizing: string;
  terms: string;
  ballByBall: string;
  autoHighlights: string;
  inningsSummary: string;
  show3D: string;
  hide3D: string;
  full3DView: string;
  timeTravel: string;
  backToLive: string;
  shareCard: string;
  manhattanTitle: string;
  wormTitle: string;
  momentumTitle: string;
  projectedTitle: string;
  currentPair: string;
  runComposition: string;
  phaseBreakdown: string;
  overMatrix: string;
  batting: string;
  overLabel: string;
  powerplay: string;
  middleOvers: string;
  deathOvers: string;
  predictTitle: string;
  chatTitle: string;
  askTitle: string;
}

const EN: UiStrings = {
  navFeed: 'Feed',
  navStadium: '3D Pitch',
  navPredict: 'Predict',
  navChat: 'Chat',
  navAsk: 'Ask',
  navStats: 'Stats',
  signIn: 'Sign In',
  light: 'Light',
  dark: 'Dark',
  lowData: 'Low data',
  on: 'on',
  off: 'off',
  controlMetrics: 'Control & Metrics',
  live: 'Live',
  offline: 'Offline',
  reconnecting: 'Reconnecting…',
  held: 'Held',
  holdBtn: 'Pause Feed',
  resumeLiveBtn: 'Go Live',
  onStrike: 'On strike',
  nonStriker: 'Non-striker',
  bowling: 'Bowling',
  winEstimate: 'Win estimate',
  recent: 'Recent',
  target: 'Target',
  extras: 'Extras',
  foursSixes: '4s / 6s',
  crr: 'CRR',
  rrr: 'RRR',
  catchMeUp: 'Catch me up',
  summarizing: 'Summarizing…',
  terms: 'Terms',
  ballByBall: 'Ball by ball',
  autoHighlights: 'Key highlights',
  inningsSummary: 'Innings summary',
  show3D: 'Show 3D Pitch stage',
  hide3D: 'Hide 3D Pitch stage',
  full3DView: 'Full 3D View',
  timeTravel: 'Time-Travel Scorecard',
  backToLive: 'Back to live',
  shareCard: 'Share card',
  manhattanTitle: '3D Manhattan · Runs per Over',
  wormTitle: 'Cumulative Worm & Pace Curve',
  momentumTitle: '3D Momentum & Pressure Wave',
  projectedTitle: 'Projected Total (20 Overs)',
  currentPair: 'Current Pair',
  runComposition: 'Run Composition',
  phaseBreakdown: 'Phase Breakdown',
  overMatrix: 'Over-by-Over Matrix',
  batting: 'Batting',
  overLabel: 'ov',
  powerplay: 'Powerplay',
  middleOvers: 'Middle',
  deathOvers: 'Death',
  predictTitle: 'Over Predictions',
  chatTitle: 'Fan Chat',
  askTitle: 'Ask the Match',
};

const HINGLISH: UiStrings = {
  navFeed: 'Feed',
  navStadium: '3D Pitch',
  navPredict: 'Predict',
  navChat: 'Chat',
  navAsk: 'Poochho',
  navStats: 'Stats',
  signIn: 'Sign In',
  light: 'Light',
  dark: 'Dark',
  lowData: 'Low data',
  on: 'on',
  off: 'off',
  controlMetrics: 'Control & Metrics',
  live: 'Live',
  offline: 'Offline',
  reconnecting: 'Dobara jud raha…',
  held: 'Roka hua',
  holdBtn: 'Feed Roko',
  resumeLiveBtn: 'Live Chalu',
  onStrike: 'Strike par',
  nonStriker: 'Non-striker',
  bowling: 'Bowling',
  winEstimate: 'Jeet ka andaza',
  recent: 'Pichli balls',
  target: 'Lakshya',
  extras: 'Extras',
  foursSixes: '4s / 6s',
  crr: 'CRR',
  rrr: 'RRR',
  catchMeUp: 'Quick recap',
  summarizing: 'Ban raha hai…',
  terms: 'Rules',
  ballByBall: 'Ball-by-ball',
  autoHighlights: 'Khaas pal',
  inningsSummary: 'Paari ka saar',
  show3D: '3D Pitch dikhao',
  hide3D: '3D Pitch chhupao',
  full3DView: 'Poora 3D View',
  timeTravel: 'Time-Travel Scorecard',
  backToLive: 'Live par wapas',
  shareCard: 'Card share',
  manhattanTitle: '3D Manhattan · Har Over ke Runs',
  wormTitle: 'Cumulative Worm aur Pace Curve',
  momentumTitle: '3D Momentum aur Pressure Wave',
  projectedTitle: 'Projected Score (20 Over)',
  currentPair: 'Abhi ki Jodi',
  runComposition: 'Runs ka Split',
  phaseBreakdown: 'Phase Breakdown',
  overMatrix: 'Har Over ka Matrix',
  batting: 'Batting',
  overLabel: 'ov',
  powerplay: 'Powerplay',
  middleOvers: 'Middle',
  deathOvers: 'Death',
  predictTitle: 'Over Prediction',
  chatTitle: 'Fan Chat',
  askTitle: 'Match se Poochho',
};

const HI: UiStrings = {
  navFeed: 'फ़ीड',
  navStadium: '3D पिच',
  navPredict: 'अनुमान',
  navChat: 'चैट',
  navAsk: 'पूछें',
  navStats: 'आँकड़े',
  signIn: 'साइन इन',
  light: 'लाइट',
  dark: 'डार्क',
  lowData: 'कम डेटा',
  on: 'चालू',
  off: 'बंद',
  controlMetrics: 'कंट्रोल और आँकड़े',
  live: 'लाइव',
  offline: 'ऑफ़लाइन',
  reconnecting: 'पुनः जुड़ रहा है…',
  held: 'रुका हुआ',
  holdBtn: 'फ़ीड रोकें',
  resumeLiveBtn: 'लाइव देखें',
  onStrike: 'स्ट्राइक पर',
  nonStriker: 'नॉन-स्ट्राइकर',
  bowling: 'गेंदबाज़ी',
  winEstimate: 'जीत की संभावना',
  recent: 'हाल की गेंदें',
  target: 'लक्ष्य',
  extras: 'अतिरिक्त',
  foursSixes: 'चौके / छक्के',
  crr: 'वर्तमान दर',
  rrr: 'ज़रूरी दर',
  catchMeUp: 'तुरंत सारांश',
  summarizing: 'तैयार हो रहा…',
  terms: 'नियम',
  ballByBall: 'गेंद-दर-गेंद',
  autoHighlights: 'मुख्य झलकियाँ',
  inningsSummary: 'पारी का सारांश',
  show3D: '3D पिच दिखाएँ',
  hide3D: '3D पिच छुपाएँ',
  full3DView: 'पूरा 3D दृश्य',
  timeTravel: 'टाइम-ट्रैवल स्कोरकार्ड',
  backToLive: 'लाइव पर लौटें',
  shareCard: 'कार्ड शेयर करें',
  manhattanTitle: '3D मैनहट्टन · प्रति ओवर रन',
  wormTitle: 'कुल स्कोर वॉर्म और गति वक्र',
  momentumTitle: '3D मोमेंटम और दबाव ग्राफ़',
  projectedTitle: 'अनुमानित कुल स्कोर (20 ओवर)',
  currentPair: 'मौजूदा साझेदारी',
  runComposition: 'रनों का विभाजन',
  phaseBreakdown: 'फ़ेज़ के आँकड़े',
  overMatrix: 'ओवर-दर-ओवर मैट्रिक्स',
  batting: 'बल्लेबाज़ी',
  overLabel: 'ओवर',
  powerplay: 'पावरप्ले',
  middleOvers: 'मिडिल',
  deathOvers: 'डेथ ओवर',
  predictTitle: 'ओवर अनुमान',
  chatTitle: 'फ़ैन चैट',
  askTitle: 'मैच से पूछें',
};

export const UI_STRINGS: Record<CommentaryLang, UiStrings> = {
  en: EN,
  hinglish: HINGLISH,
  hi: HI,
};

export function translatePhase(oversCompleted: number, lang: CommentaryLang): string {
  const s = UI_STRINGS[lang];
  if (oversCompleted < 6) return s.powerplay;
  if (oversCompleted < 15) return s.middleOvers;
  return s.deathOvers;
}

/**
 * Guaranteed multi-language ball commentary line.
 * If stored hi/hinglish matches English (e.g. legacy seeded DB rows), synthesizes
 * crisp Devanagari Hindi or Roman Hinglish directly from the ball's real data.
 */
export function buildCommentaryLine(ball: BallMessage, lang: CommentaryLang): string {
  const { batter, bowler, runsBat, extra, extraRuns, wicket } = ball;
  if (lang === 'hi') {
    if (wicket) return `विकेट! ${bowler} ने ${batter} को आउट किया (${wicket.kind}) — मैच में बड़ा झटका।`;
    if (extra === 'wide') return `वाइड गेंद! ${bowler} की गेंद लाइन से बाहर, ${extraRuns} अतिरिक्त रन।`;
    if (extra === 'noball') return `नो-बॉल! ${bowler} ने ओवरस्टेप किया, ${extraRuns} अतिरिक्त रन और अगली गेंद फ़्री हिट।`;
    if (extra === 'bye' || extra === 'legbye') {
      return `शानदार दौड़! ${batter} ने ${extraRuns} ${extra === 'bye' ? 'बाई' : 'लेग-बाई'} रन पूरा किया।`;
    }
    if (runsBat === 6) return `छक्का! ${batter} ने ${bowler} की गेंद को सीधे स्टैंड्स में पहुँचा दिया!`;
    if (runsBat === 4) return `चौका! ${batter} ने ${bowler} के ख़िलाफ़ गैप में शानदार शॉट लगाया।`;
    if (runsBat === 0) return `डॉट बॉल। ${bowler} ने सटीक लाइन पर गेंद डालकर ${batter} को खामोश रखा।`;
    return `${batter} ने ${bowler} की गेंद को गैप में खेलकर ${runsBat} रन लिया।`;
  }
  if (lang === 'hinglish') {
    if (wicket) return `WICKET! ${bowler} ne ${batter} ko ${wicket.kind} kar diya — stadium mein zabardast shor!`;
    if (extra === 'wide') return `Wide ball ${bowler} se, ${extraRuns} extra run mila aur dobara ball dalni hogi.`;
    if (extra === 'noball') return `No-ball! ${bowler} ne overstep kiya — ${extraRuns} extra aur agli ball Free Hit!`;
    if (extra === 'bye' || extra === 'legbye') return `Smart running! ${batter} ne ${extraRuns} ${extra} chura liya.`;
    if (runsBat === 6) return `CHHAKKA! ${batter} ne ${bowler} ko seedha stands mein bhej diya — six runs!`;
    if (runsBat === 4) return `CHAUKA! ${batter} ki kamaal timing ${bowler} ke khilaaf, boundary pakki.`;
    if (runsBat === 0) return `Dot ball. ${bowler} ki tight line, ${batter} koi run nahi nikaal paaye.`;
    return `${batter} ne ${bowler} ki ball gap mein kheli aur ${runsBat} ${runsBat === 1 ? 'run' : 'runs'} liye.`;
  }
  if (wicket) return `WICKET! ${bowler} sends ${batter} packing (${wicket.kind}).`;
  if (extra === 'wide') return `Wide ball from ${bowler}, ${extraRuns} extra run.`;
  if (extra === 'noball') return `No-ball from ${bowler}, Free Hit coming up.`;
  if (extra === 'bye' || extra === 'legbye') return `Sharp running by ${batter} for ${extraRuns} ${extra}.`;
  if (runsBat === 6) return `SIX! ${batter} launches ${bowler} clean over the ropes.`;
  if (runsBat === 4) return `FOUR! ${batter} drives ${bowler} crisply to the boundary.`;
  if (runsBat === 0) return `Dot ball. ${bowler} keeps ${batter} quiet with a tight line.`;
  return `${batter} works ${bowler} into the gap for ${runsBat} ${runsBat === 1 ? 'run' : 'runs'}.`;
}

export function localizeBallCommentary(ball: BallMessage, lang: CommentaryLang): string {
  const stored = ball.commentaryLang?.[lang];
  const storedEn = ball.commentaryLang?.en || ball.commentary || '';
  if (lang === 'en') {
    return stored || storedEn || buildCommentaryLine(ball, 'en');
  }
  // If stored hi/hinglish actually differs from English, trust it (real Gemini output)
  if (stored && stored.trim().length > 0 && stored.trim() !== storedEn.trim()) {
    return stored;
  }
  // Otherwise synthesize real Hindi/Hinglish so legacy seeded balls translate cleanly too
  return buildCommentaryLine(ball, lang);
}
