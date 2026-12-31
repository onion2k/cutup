/**
 * Names that are said by their letters, such as AI and CEO. The list of how words are said takes one that is in capitals for the
 * word that it looks like, or guesses at one, so that AI was said as "eye". Written with a stop between its letters it says each
 * of them, so those that are known to be said so are given to it like that. Any other can be typed so: `A.B.C.`
 */

// Not those that people shout as words, such as IT, US and AM, which the list tells apart by itself, nor any that is said as one, such as RAM.
const SAID =
  'AI AGI ADHD API AR ATM AWS BBC BMX CBT CEO CFO CGI CIA CIO CLI CMO CMS COO CPA CPC CPL CPM CPU CRM CTA CTO CTR DIY DNA EP ERP ESG ETF EU EV FAQ FBI FYI GDP GDPR GIS GPU GTM HR ICP IDE IPO IP IQ IRL KPI LMS MRI NDA NGO OEM OKR PDF PHP PSA PTO QA QC QR RCS RFP ROI RSVP RSS SDK SDR SEC SEM SEO SLA SME SMS SQL SSO SVG TLDR UAE UAT UFO UGC UI UK UN URL USA USB USP UX VAT VIP VPN VR XR'.split(
    ' ',
  );
/** Each by itself, or as many, or as whose it is, but not in the middle of a word. */
const NAMED = new RegExp(`(?<![\\p{L}\\p{N}.])(${SAID.join('|')})(['’]?s)?(?![\\p{L}\\p{N}]|\\.\\p{L})`, 'gu');

/** What may stand between a name and the end of its word, where a mark can be put that comes back. */
const LAST = /^["”)\]}.,;:!?…]*(?:\s|$)/;
const ending = (letter: string) => (/[HSX]/.test(letter) ? 'ᵻz' : /[FKPT]/.test(letter) ? 's' : 'z');

/** How a text is said, by what says that of one, with those names by their letters. */
export async function lettered(written: string, sounds: (text: string) => Promise<string>): Promise<string> {
  // As in OpenAI, which has it at its end.
  const text = written.replace(/(?<=\p{Ll}{2})(?=AI(?![\p{L}\p{N}]))/gu, ' ');
  // A name is closed by a bracket, or a full stop after it would be taken for its own and not be heard. All brackets that close
  // come back, as they are, in order, and each of ours is made what a name that is more than one ends with, or nothing.
  const closing: (string | undefined)[] = [];
  let [spelt, so] = ['', 0];
  const upTo = (end: number) => {
    const between = text.slice(so, end);
    closing.push(...Array.from(between.matchAll(/[)\]}]/g), () => undefined));
    spelt += between;
  };
  for (const { 0: whole, 1: name, 2: more, index } of text.matchAll(NAMED)) {
    upTo(index);
    so = index + whole.length;
    spelt += [...name!].join('.');
    if (!LAST.test(text.slice(so))) continue;
    spelt += ']';
    closing.push(more ? ending(name!.at(-1)!) : '');
  }
  if (!so) return sounds(text);
  upTo(text.length);
  let nth = 0;
  const said = (await sounds(spelt)).replaceAll(')', (one) => closing[nth++] ?? one);
  // One in the middle of a word is not given back, and it is not known which is which.
  return nth === closing.length ? said : sounds(text);
}
