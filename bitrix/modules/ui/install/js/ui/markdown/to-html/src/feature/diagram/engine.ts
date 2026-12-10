import { Runtime, Type } from 'main.core';

// A diagram as mermaid reads it: the text its parser gets and the YAML of its front matter, null without one.
type DiagramText = { code: string, frontMatter: string | null };

// ui.mermaid draws with the given config in its page queue and restores the page config afterwards.
export type MermaidApi = {
	renderDiagram(
		id: string,
		source: string,
		config: Record<string, unknown>,
		options: { timeout: number, types: ReadonlyArray<string>, accepts: (diagram: DiagramText) => boolean },
	): Promise<{ svg: string }>;
};

// The diagram types drawn for the reader, as mermaid detects them; the source of any other stays as it is.
// Every type has constructs of its own that load a resource or lay out far beyond the text, so a type is added
// only once those are checked.
export const DIAGRAM_TYPES: ReadonlyArray<string> = Object.freeze([
	'flowchart',
	'flowchart-v2',
	'sequence',
	'class',
	'classDiagram',
	'state',
	'stateDiagram',
	'er',
	'gantt',
	'pie',
]);

// The word that opens a diagram of DIAGRAM_TYPES. mermaid looks for it where the text starts once the front matter,
// the directives and the comment lines are gone, so in the source it starts a line or follows a directive.
// A source without one is of a type that is not drawn, and ui.mermaid (~4MB) is not loaded for it. Only a hint:
// it lets through more than is drawn, and mermaid tells the type itself.
const DRAWN_TYPE = /(?:^|%%)\s*(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie)/m;

// Layout runs synchronously on the main thread and cannot be interrupted, so oversized input is refused up front.
export const MAX_DIAGRAM_SOURCE_LENGTH = 20000;

// A layout may wait for the network (an image shape), and the diagrams after it wait for the layout.
// ui.mermaid counts it from the start of the render, not from the call: the wait in its queue is not included.
export const DRAW_TIMEOUT = 10000;

// The longest wait for one diagram: for its turn in the queue of ui.mermaid, then for its drawing. The queue has
// to wait for a render that was given up, of this page or of another consumer, and such a render may never end.
export const DRAW_WAIT = 2 * DRAW_TIMEOUT;

// drawDiagram() gives it when DRAW_WAIT has passed: the diagrams drawn next would wait for the same render.
// It gives it at once until ui.mermaid ends the diagram given up, so the documents of the page that follow
// do not wait for DRAW_WAIT each.
export const BUSY = Symbol('busy');

// The shape data of a node with an image, `A@{ img: "https://…" }`: mermaid loads it in the reader's browser
// while it lays out, and the diagram image could not show it anyway. It waits for decode() of a data URL too,
// which a hidden tab never ends, and the diagrams after it wait as well. Shape data is YAML, where the key may come
// quoted, escaped or from an alias, so in a source with shape data every word img and every backslash refuse
// the diagram; a label with the word img is refused along with them.
const SHAPE_DATA = /@\s*\{/;
const IMAGE = /\bimg\b/i;
const ESCAPE = /\\/;

// The CSS a source sets (classDef and style of flowchart, state and class diagrams take the rest of the line as it is)
// goes into a scratch SVG in the page before the diagram becomes an image, and the reader's browser loads what
// it references. Every CSS function and rule that loads a resource is refused, also spelled with CSS escapes;
// a label with such text is refused along with them. A name that only ends with one, getUrl(, is no CSS function;
// a hyphen before it is still a vendor prefix.
const CSS_FETCH = /(?<![\w\u0080-\uFFFF])(?:url|src|image|image-set|cross-fade)\(|@import/i;
const CSS_ESCAPE = /\\(?:([\da-f]{1,6})\s?|([^\da-f]))/gi;
const MAX_CODE_POINT = 0x10FFFF;

// The config of a front matter is YAML, and mermaid's sanitizer walks every reference to a mapping anew: aliases
// two to a level make 2^N branches out of N short lines, and 35 levels never end. An anchor or alias in the front
// matter refuses the diagram, and so does & or * opening a word of the title.
const YAML_ANCHOR_OR_ALIAS = /(?:^|[^\p{L}\p{N}])[&*]\S/u;

// With excluded days mermaid moves through a gantt task one day at a time, in a synchronous loop: a task of
// 50000000d, or one between far apart dates, never ends. The span of a task cannot be told from the source
// (durations, end dates, after/until, any dateFormat), so a gantt with excludes is refused; so is a label
// with the word, as the lexer reads excludes wherever a token starts. No other type walks days: a text
// without the word gantt, which opens such a diagram, is none.
const GANTT = /gantt/i;
const GANTT_EXCLUDES = /excludes\s/i;

const GANTT_WIDTH = 800;

// The diagram is shown as an image, and an SVG image renders no foreignObject: labels must be native text.
const DIAGRAM_CONFIG: Readonly<Record<string, unknown>> = Object.freeze({
	startOnLoad: false,
	securityLevel: 'strict',
	theme: 'default',
	// Without it a broken diagram is drawn as an error picture into the page and left there.
	suppressErrorRendering: true,
	htmlLabels: false,
	flowchart: { htmlLabels: false },
	class: { htmlLabels: false },
	state: { htmlLabels: false },
	// Ignores htmlLabels: any textPlacement but 'fo' (foreignObject) is native text.
	sequence: { textPlacement: 'tspan' },
	// Otherwise gantt takes the width of the page at drawing time, not of the diagram.
	gantt: { useWidth: GANTT_WIDTH },
	// mermaid puts the HTML of a label into live elements of the page, to measure a math message for one,
	// and the reader's browser loads what it references. Replaces mermaid's own FORBID_TAGS: ['style'].
	dompurifyConfig: {
		FORBID_TAGS: ['style', 'img', 'image', 'picture', 'source', 'video', 'audio', 'track', 'input', 'iframe',
			'object', 'embed', 'link', 'feImage'],
		FORBID_ATTR: ['src', 'srcset', 'poster', 'background', 'href', 'xlink:href', 'style'],
	},
	// Keys an %%{init}%% directive cannot set, at any depth: mermaid drops them from every nested section,
	// so the rest of a section such as flowchart.curve stays configurable. mermaid's own defaults are kept in the list.
	secure: [
		'secure',
		'securityLevel',
		'startOnLoad',
		'maxTextSize',
		'suppressErrorRendering',
		'maxEdges',
		'theme',
		'htmlLabels',
		'textPlacement',
		'useWidth',
		// Go into the diagram CSS as they are: mermaid only drops a value with < > or url(data:, so a directive
		// could add a background with a remote url() that the reader's browser fetches while the diagram lays out.
		'themeCSS',
		'themeVariables',
		'fontFamily',
		'altFontFamily',
		// Absolute marker urls carry the page address, and inside the image they point nowhere: no arrowheads.
		'arrowMarkerAbsolute',
		'dompurifyConfig',
	],
});

const ID_PREFIX = 'ui-markdown-diagram-';

let loading: Promise<MermaidApi | null> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let counter = 0;
// The ui.mermaid whose queue still holds a diagram given up after DRAW_WAIT. Diagrams are drawn one at a time,
// so there is one such diagram at most.
const holding: WeakSet<MermaidApi> = new WeakSet();

/**
 * ui.mermaid (~4MB) is loaded on first demand only; a failed load is retried by the next call.
 */
export function loadMermaid(): Promise<MermaidApi | null>
{
	if (loading === null)
	{
		const attempt = load();
		loading = attempt;
		// Forgotten from outside the attempt, once it has been remembered, and only while it is still the one
		// remembered: a load that fails at once has no record yet, a late failure must not drop a newer attempt.
		void attempt.then((mermaid: MermaidApi | null): void => {
			if (mermaid === null && loading === attempt)
			{
				loading = null;
			}
		});
	}

	return loading;
}

async function load(): Promise<MermaidApi | null>
{
	try
	{
		const exports = await Runtime.loadExtension('ui.mermaid') as unknown as Partial<MermaidApi>;
		if (Type.isFunction(exports?.renderDiagram))
		{
			return exports as MermaidApi;
		}
	}
	catch
	{
		// an unavailable extension
	}

	return null;
}

/**
 * Forgets the loaded extension, so the next loadMermaid() loads it again.
 */
export function resetMermaid(): void
{
	loading = null;
}

/**
 * The SVG markup of a diagram whose source isDrawable() has passed, or null when ui.mermaid refuses it: it has,
 * as mermaid reads it, what isDrawable() refuses or YAML aliases in its front matter, is not of DIAGRAM_TYPES,
 * takes longer than DRAW_TIMEOUT or is not a valid diagram. BUSY when ui.mermaid does not answer in DRAW_WAIT,
 * and at once while it still holds the diagram it did not answer for.
 */
export function drawDiagram(mermaid: MermaidApi, source: string): Promise<string | null | typeof BUSY>
{
	// This one would wait behind the diagram given up for DRAW_WAIT as well and then stay in the queue too.
	if (holding.has(mermaid))
	{
		return Promise.resolve(BUSY);
	}

	const drawing = mermaid.renderDiagram(
		`${ID_PREFIX}${counter++}`,
		source,
		{ ...DIAGRAM_CONFIG },
		{ timeout: DRAW_TIMEOUT, types: DIAGRAM_TYPES, accepts },
	).then(({ svg }) => svg, () => null);

	return new Promise((resolve) => {
		// ui.mermaid cannot take the diagram back: if its turn comes later, the drawing is dropped.
		const timer = setTimeout(() => {
			holding.add(mermaid);
			resolve(BUSY);
		}, DRAW_WAIT);
		void drawing.then((svg: string | null): void => {
			clearTimeout(timer);
			// The queue of ui.mermaid has got to the diagram: the next ones are drawn again.
			holding.delete(mermaid);
			resolve(svg);
		});
	});
}

/**
 * Whether the source is worth drawing at all: not an oversized one, one that opens no diagram of DIAGRAM_TYPES
 * or one that, as written, has an image shape or CSS that loads a resource, or a gantt with excluded days.
 * Told without ui.mermaid, which then has the same checks made on the diagram as mermaid reads it.
 */
export function isDrawable(source: string): boolean
{
	return source.length <= MAX_DIAGRAM_SOURCE_LENGTH && DRAWN_TYPE.test(source) && passesChecks(source);
}

// The source as written does not tell what mermaid parses: before its parser runs, mermaid takes the front matter
// off and drops every %%{…}%% directive, wherever it stands. A directive inside a word joins the word back, and one
// that opens in the front matter ends with it. So ui.mermaid, which knows how the library reads a text, calls this
// with the text the parser gets and the YAML of the front matter.
function accepts({ code, frontMatter }: DiagramText): boolean
{
	return passesChecks(code) && !(frontMatter !== null && YAML_ANCHOR_OR_ALIAS.test(frontMatter));
}

function passesChecks(text: string): boolean
{
	return !loadsImage(text)
		&& !loadsRemoteCss(text)
		&& !excludesGanttDays(text);
}

function excludesGanttDays(text: string): boolean
{
	return GANTT.test(text) && GANTT_EXCLUDES.test(text);
}

function loadsRemoteCss(source: string): boolean
{
	return CSS_FETCH.test(cssUnescaped(source));
}

// As the CSS tokenizer reads an escape: u\72l( and \75 rl( are url( too.
function cssUnescaped(source: string): string
{
	return source.replaceAll(CSS_ESCAPE, (
		escape: string,
		hex: string | undefined,
		char: string | undefined,
	): string => {
		if (hex === undefined)
		{
			return char ?? '';
		}
		const code = Number.parseInt(hex, 16);

		return code === 0 || code > MAX_CODE_POINT ? '\uFFFD' : String.fromCodePoint(code);
	});
}

function loadsImage(source: string): boolean
{
	return SHAPE_DATA.test(source) && (IMAGE.test(source) || ESCAPE.test(source));
}

/**
 * Runs the diagram jobs of the Markdown renderers one at a time, so the diagrams of one document are drawn
 * together; ui.mermaid itself orders the single renders of all its consumers.
 */
export function enqueue<T>(job: () => Promise<T>): Promise<T>
{
	// The queue never rejects: it is always the settled tail of the previous job.
	const run = queue.then(job);
	queue = run.catch(() => {});

	return run;
}
