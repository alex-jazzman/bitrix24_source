import { Bold } from '@tiptap/extension-bold';
import { Italic } from '@tiptap/extension-italic';
import { Strike } from '@tiptap/extension-strike';
import { Underline } from '@tiptap/extension-underline';
import { Code } from '@tiptap/extension-code';
import { CodeBlock } from './code-block/code-block-extension';
import { Blockquote } from '@tiptap/extension-blockquote';
import { Callout, CalloutInputEnter } from './callout-extension';
import { BulletList } from '@tiptap/extension-bullet-list';
import { OrderedList } from '@tiptap/extension-ordered-list';
import { ListItem } from '@tiptap/extension-list-item';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Highlight } from '@tiptap/extension-highlight';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { Typography } from '@tiptap/extension-typography';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import { Link } from '@tiptap/extension-link';
import { InputRule } from '@tiptap/core';
import { sanitizeUrl } from '../utils/url';
import { rebaseInternalNoteLink } from '../utils/internal-link';
import { withIndexedInlineStart } from './marked-run-index';
import { Lexer } from 'marked';

// Single `[text](url "title")` markdown link, not the `[[image ...]]` asset syntax (double bracket) —
// the lookbehind rejects a `[` immediately before ours without consuming it (range.from must stay
// exactly at the opening `[`, see @tiptap/core InputRule.ts `range.from = from - (match[0].length - text.length)`).
// URL group stops at the first ')' or whitespace — full parenthesized URLs are handled on paste (P3.T2).
const LINK_MD_INPUT_RULE = /(?<!\[)\[([^[\]\n]+)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)$/;

function isInsideCodeBlock(state: Object): boolean
{
	const { $from } = state.selection;
	for (let depth = $from.depth; depth >= 0; depth--)
	{
		if ($from.node(depth).type.name === 'codeBlock')
		{
			return true;
		}
	}

	return false;
}

function rangeHasLinkMark(state: Object, from: number, to: number): boolean
{
	const linkMarkType = state.schema.marks.link;

	return state.doc.rangeHasMark(from, to, linkMarkType);
}

function rangeHasCodeMark(state: Object, from: number, to: number): boolean
{
	const codeMarkType = state.schema.marks.code;

	return state.doc.rangeHasMark(from, to, codeMarkType);
}

const LinkWithInputRule = Link.extend({
	addOptions()
	{
		return {
			...this.parent?.(),
			// The router base of the circuit the document is being read in. See renderHTML below.
			routerBase: '/note/',
		};
	},
	// Base Link is inclusive when autolink is on, which makes typing at a link's end grow the link
	// and traps the caret. Force non-inclusive: autolink still works via appendTransaction on whitespace.
	inclusive()
	{
		return false;
	},
	// A link to a neighbouring article is saved as the combat address `/note/document/{id}/`, and the
	// click handler of the editor turns it into a route of the SPA whatever the circuit. The address
	// itself, though, is what the browser shows on hover, opens in a new tab and copies - and outside
	// the workspace it leads a visitor to the login page. So under a public base the rendered anchor
	// carries the address of that base. Only the rendering changes: the document keeps the combat
	// address, which is the one the workspace saved and the one a moderator sees.
	renderHTML({ HTMLAttributes })
	{
		const rebased = rebaseInternalNoteLink(HTMLAttributes.href, this.options.routerBase);

		return this.parent?.({
			HTMLAttributes: rebased === null ? HTMLAttributes : { ...HTMLAttributes, href: rebased },
		});
	},
	// One-shot handoff to the floating popup: the range of a link just created by the markdown
	// input rule. The popup consumes and clears it to suppress its own auto-open (see
	// link-floating-popup.js syncVisibilityWithCaret) — a typing conversion is not an explicit
	// "edit this link" interaction, so the popup must stay closed until the user clicks/re-enters.
	addStorage()
	{
		return { suppressPopupRange: null };
	},
	addInputRules()
	{
		const extension = this;

		return [
			new InputRule({
				find: LINK_MD_INPUT_RULE,
				handler: ({ state, range, match }) => {
					const text = match[1];
					const raw = match[2];
					const title = match[3];
					if (!text)
					{
						return null;
					}

					const href = sanitizeUrl(raw);
					if (!href)
					{
						return null;
					}

					// Code excludes 'link' in the schema (excludes: 'code link'), so letting this rule fire
					// inside inline code would silently replace the code mark with a link.
					if (
						isInsideCodeBlock(state)
						|| rangeHasLinkMark(state, range.from, range.to)
						|| rangeHasCodeMark(state, range.from, range.to)
					)
					{
						return null;
					}

					const { tr } = state;
					const linkMarkType = state.schema.marks.link;
					tr.insertText(text, range.from, range.to);
					tr.addMark(range.from, range.from + text.length, linkMarkType.create(
						title === undefined ? { href } : { href, title },
					));
					tr.removeStoredMark(linkMarkType);
					extension.storage.suppressPopupRange = { from: range.from, to: range.from + text.length };
				},
			}),
		];
	},
});

function ensureParagraphInlineTokens(tokens)
{
	const lexer = new Lexer();

	return tokens.map((t) => {
		if (t.type === 'paragraph' && t.text && (!t.tokens || t.tokens.length === 0))
		{
			return { ...t, tokens: lexer.inlineTokens(t.text) };
		}

		return t;
	});
}

const SafeListItem = ListItem.extend({
	parseMarkdown: (token, helpers) => {
		if (token.type !== 'list_item')
		{
			return [];
		}

		let content = [];

		if (token.tokens && token.tokens.length > 0)
		{
			const normalizedTokens = token.tokens.map((t) => {
				if (t.type === 'heading')
				{
					return { ...t, type: 'paragraph' };
				}

				if (t.type === 'text')
				{
					return { ...t, type: 'paragraph' };
				}

				return t;
			});

			const hasParagraphTokens = normalizedTokens.some((t) => t.type === 'paragraph');

			if (hasParagraphTokens)
			{
				content = helpers.parseChildren(ensureParagraphInlineTokens(normalizedTokens));
			}
			else
			{
				const firstToken = normalizedTokens[0];
				if (firstToken && firstToken.type === 'text')
				{
					let inlineTokens = firstToken.tokens;
					if (!inlineTokens || inlineTokens.length === 0)
					{
						const lexer = new Lexer();
						inlineTokens = lexer.inlineTokens(firstToken.text || '');
					}
					const inlineContent = inlineTokens.length > 0
						? helpers.parseInline(inlineTokens)
						: [{ type: 'text', text: firstToken.text || '' }];

					content = [
						{ type: 'paragraph', content: inlineContent },
					];

					if (normalizedTokens.length > 1)
					{
						const additionalContent = helpers.parseChildren(normalizedTokens.slice(1));
						content.push(...additionalContent);
					}
				}
				else
				{
					content = helpers.parseChildren(normalizedTokens);
				}
			}
		}

		if (content.length === 0)
		{
			content = [{ type: 'paragraph', content: [] }];
		}

		return { type: 'listItem', content };
	},
});

const CleanOrderedList = OrderedList.extend({
	markdownTokenizer: null,
	parseMarkdown: (token, helpers) => {
		if (token.type !== 'list' || !token.ordered)
		{
			return [];
		}

		const content = token.items ? helpers.parseChildren(token.items) : [];
		const startValue = token.start || 1;

		if (startValue !== 1)
		{
			return {
				type: 'orderedList',
				attrs: { start: startValue },
				content,
			};
		}

		return {
			type: 'orderedList',
			content,
		};
	},
});

// The first non-blank line of a task list, as the item pattern of the library sees it.
const TASK_LIST_START = /^(?:[^\S\n]*\n)*[^\S\n]*[-+*][^\S\n]+\[[ xX]\][^\S\n]+/;
const taskListTokenizer = TaskList.config.markdownTokenizer;

// The library tokenizer splits the whole rest of the document into lines before it looks at the
// first one, at every block: a large paste or import took seconds. A source that does not start
// with a task item is refused before that, as the tokenizer would refuse it after.
const LinearTaskList = TaskList.extend({
	markdownTokenizer: {
		...taskListTokenizer,
		tokenize(src, tokens, lexer)
		{
			return TASK_LIST_START.test(src) ? taskListTokenizer.tokenize(src, tokens, lexer) : undefined;
		},
	},
});

const CustomHorizontalRule = HorizontalRule.extend({
	renderHTML({ HTMLAttributes })
	{
		return ['div', { ...HTMLAttributes, 'data-type': 'horizontalRule' }, ['hr']];
	},
});

const COLOR_MARK_TOKEN = 'colorMark';
const COLOR_OPEN = '{color:';
const COLOR_CLOSE = '{/color}';

/**
 * Whitelists CSS color values so a `{color:VALUE}` markdown token can only ever become a safe inline
 * `color:` style: hex (#rgb / #rgba / #rrggbb / #rrggbbaa), rgb()/rgba(), hsl()/hsla(), or a bare CSS
 * named color. Anything else (url(), expression(), CSS keywords, over-long input) is rejected.
 * Mirrors HtmlToMarkdown::normalizeColor() on the import side so both ends agree on what survives.
 * Legibility is decided there, not here: the import converter drops white because the foreign markup
 * rendered it against its own background, while a white the user picked in the editor round-trips -
 * the document canvas follows the theme.
 */
function isSafeColor(value): boolean
{
	if (typeof value !== 'string')
	{
		return false;
	}

	const v = value.trim();
	if (v === '' || v.length > 32)
	{
		return false;
	}

	if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v))
	{
		return true;
	}

	if (/^rgba?\(\s*[0-9.,%\s]+\)$/i.test(v) || /^hsla?\(\s*[0-9.,%\s]+\)$/i.test(v))
	{
		return true;
	}

	if (/^[a-z]{3,20}$/i.test(v))
	{
		const reserved = ['inherit', 'initial', 'unset', 'revert', 'currentcolor', 'transparent', 'none', 'auto'];

		return !reserved.includes(v.toLowerCase());
	}

	return false;
}

const COLOR_VALUE_MAX_LENGTH = 32;

type ColorMarkerIndex = {
	text: string,
	length: number,
	positions: Int32Array,
	closes: Uint8Array,
	matches: Int32Array,
	tokenStarts: ?Int32Array,
};

/**
 * Indexes every `{color:` / `{/color}` marker of `src` and, for each marker, the first closing marker
 * at or after it that brings the nesting depth back to where it was before that marker. A token
 * scanned from any point of the text closes exactly there, so one linear pass answers every later
 * scan. Positions are stored as offsets from the end of the text: marked hands a tokenizer shrinking
 * suffixes of one source, and an offset from the end stays the same in every one of them.
 */
function buildColorMarkerIndex(src: string): ColorMarkerIndex
{
	const positions = [];
	const closes = [];
	let at = src.indexOf('{');
	while (at !== -1)
	{
		// Markers never overlap: each has its only `{` in front, so this walk sees the same markers
		// as a char-by-char scan started anywhere outside a marker.
		if (src.startsWith(COLOR_CLOSE, at))
		{
			positions.push(src.length - at);
			closes.push(true);
			at = src.indexOf('{', at + COLOR_CLOSE.length);
		}
		else if (src.startsWith(COLOR_OPEN, at))
		{
			positions.push(src.length - at);
			closes.push(false);
			at = src.indexOf('{', at + COLOR_OPEN.length);
		}
		else
		{
			at = src.indexOf('{', at + 1);
		}
	}

	// Walking from the end, `balance` is (closing - opening) markers from marker k to the end. A scan
	// that starts right before marker k closes on the nearest closing marker whose own balance equals
	// the balance at k: past it the depth drops to zero for the first time.
	const matches = new Int32Array(positions.length);
	const nearestCloseByBalance = new Map();
	let balance = 0;
	for (let k = positions.length - 1; k >= 0; k--)
	{
		balance += closes[k] ? 1 : -1;
		if (closes[k])
		{
			nearestCloseByBalance.set(balance, k);
		}
		matches[k] = nearestCloseByBalance.get(balance) ?? -1;
	}

	return {
		text: src,
		length: src.length,
		positions: Int32Array.from(positions),
		closes: Uint8Array.from(closes, Number),
		matches,
		tokenStarts: null,
	};
}

// One index per marked token list: inside one inlineTokens() run every call gets a suffix of the same
// text, so the index built on the first call serves the whole run.
const colorMarkerIndexByTokens: WeakMap<Object, ColorMarkerIndex> = new WeakMap();

function getColorMarkerIndex(src: string, tokens: ?Object): ColorMarkerIndex
{
	const canCache = Boolean(tokens) && typeof tokens === 'object';
	const cached = canCache ? colorMarkerIndexByTokens.get(tokens) : null;
	if (cached && cached.length >= src.length)
	{
		return cached;
	}

	const index = buildColorMarkerIndex(src);
	if (canCache)
	{
		colorMarkerIndexByTokens.set(tokens, index);
	}

	return index;
}

// Offsets from the end decrease along the text: the first marker at or after `fromEnd` from the end.
function findFirstMarker(index: ColorMarkerIndex, fromEnd: number): number
{
	let low = 0;
	let high = index.positions.length;
	while (low < high)
	{
		const middle = (low + high) >> 1;
		if (index.positions[middle] > fromEnd)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low;
}

/**
 * Position in `src` of the `{/color}` that closes a token whose inner text starts at `innerStart`,
 * or -1 when the token is never closed.
 */
function findColorClose(src: string, innerStart: number, index: ColorMarkerIndex): number
{
	const first = findFirstMarker(index, src.length - innerStart);
	if (first === index.positions.length || index.matches[first] === -1)
	{
		return -1;
	}

	return src.length - index.positions[index.matches[first]];
}

/**
 * Index of the `}` that ends the color value of the `{color:` at the start of `src`, or -1 when there is
 * none or the trimmed value is already longer than allowed. The length is checked while walking, so a
 * run of openers with no `}` costs a short look-ahead per opener, not a scan to the end of the text.
 */
function findColorValueEnd(src: string, from: number = 0): number
{
	let firstVisible = -1;
	for (let i = from + COLOR_OPEN.length; i < src.length; i++)
	{
		const char = src[i];
		if (char === '}')
		{
			return i;
		}

		if (/\s/.test(char))
		{
			continue;
		}

		if (firstVisible === -1)
		{
			firstVisible = i;
		}
		else if (i - firstVisible >= COLOR_VALUE_MAX_LENGTH)
		{
			return -1;
		}
	}

	return -1;
}

/**
 * For every marker of the index, the first `{color:` at or after it that starts a token which really
 * tokenizes, or -1. Built once per text, on the first start() that needs it.
 */
function getColorTokenStarts(index: ColorMarkerIndex): Int32Array
{
	if (index.tokenStarts)
	{
		return index.tokenStarts;
	}

	const { text } = index;
	const tokenStarts = new Int32Array(index.positions.length);
	let next = -1;
	for (let k = index.positions.length - 1; k >= 0; k--)
	{
		if (!index.closes[k])
		{
			const at = text.length - index.positions[k];
			const closeBrace = findColorValueEnd(text, at);
			if (
				closeBrace !== -1
				&& text.slice(at + COLOR_OPEN.length, closeBrace).trim() !== ''
				&& findColorClose(text, closeBrace + 1, index) !== -1
			)
			{
				next = k;
			}
		}
		tokenStarts[k] = next;
	}
	index.tokenStarts = tokenStarts;

	return tokenStarts;
}

// The text and token list of the last tokenize() call. marked calls start() right after the
// tokenizers failed on the same step, with that text minus its first char, so start() can reuse the
// marker index of the run.
let lastTokenizedText: ?string = null;
let lastTokenizedTokens: ?Object = null;

/**
 * Where the next color token starts in `src`, or -1. Only an opener that really tokenizes is reported:
 * cutting the text at an unclosed one changes nothing in the result, but makes marked run every inline
 * start() over the rest of the text once per opener, which is quadratic on a long run of them.
 */
function findColorTokenStart(src: string): number
{
	// Not cleared here: the same tokenizer may be registered on the shared instance more than once, and
	// each registration asks start() on the same step.
	const previousText = lastTokenizedText;
	const tokens = lastTokenizedTokens;
	const isSameRun = previousText !== null
		&& Boolean(tokens) && typeof tokens === 'object'
		&& previousText.length === src.length + 1
		&& previousText.charCodeAt(1) === src.charCodeAt(0)
		&& previousText.charCodeAt(previousText.length - 1) === src.charCodeAt(src.length - 1);
	if (!isSameRun)
	{
		return src.indexOf(COLOR_OPEN);
	}

	const index = getColorMarkerIndex(src, tokens);
	const first = findFirstMarker(index, src.length);
	const next = first === index.positions.length ? -1 : getColorTokenStarts(index)[first];
	if (next === -1)
	{
		return -1;
	}

	const start = src.length - index.positions[next];

	return src.startsWith(COLOR_OPEN, start) ? start : src.indexOf(COLOR_OPEN);
}

/**
 * Scans a `{color:VALUE}...{/color}` token at the start of `src`, matching the closing marker with
 * nesting support (a colored run may contain another colored run). Returns the color value, the raw
 * matched text and the inner markdown, or null when `src` does not start a balanced color token.
 * `tokens` is the token list marked passes to the tokenizer; it keys the marker index of the text.
 */
function scanColorToken(src: string, tokens: ?Object = null): ?Object
{
	if (!src.startsWith(COLOR_OPEN))
	{
		return null;
	}

	const closeBrace = findColorValueEnd(src);
	if (closeBrace === -1)
	{
		return null;
	}

	const color = src.slice(COLOR_OPEN.length, closeBrace).trim();
	if (color === '' || color.length > COLOR_VALUE_MAX_LENGTH)
	{
		return null;
	}

	const innerStart = closeBrace + 1;
	let close = findColorClose(src, innerStart, getColorMarkerIndex(src, tokens));
	if (close !== -1 && !src.startsWith(COLOR_CLOSE, close))
	{
		// The cached index belongs to another text: the token list was reused outside marked's contract.
		close = findColorClose(src, innerStart, getColorMarkerIndex(src, null));
	}

	if (close === -1)
	{
		return null;
	}

	return {
		color,
		inner: src.slice(innerStart, close),
		raw: src.slice(0, close + COLOR_CLOSE.length),
	};
}

/**
 * Adds a `textStyle` color mark to every text node that does not already carry one, recursing into
 * child content. Used on parse so an outer `{color:...}` never overrides a nested inner color (inner
 * wins), matching ProseMirror's single-textStyle-per-node model. Mutates and returns `nodes`.
 */
function applyColorToUnmarked(nodes, color)
{
	(nodes || []).forEach((node) => {
		if (node.type === 'text')
		{
			const marks = node.marks || [];
			if (!marks.some((mark) => mark.type === 'textStyle'))
			{
				node.marks = [...marks, { type: 'textStyle', attrs: { color } }];
			}
		}
		else if (node.content)
		{
			applyColorToUnmarked(node.content, color);
		}
	});

	return nodes;
}

/**
 * Adds a markdown round-trip to the textStyle mark for the `{color:VALUE}...{/color}` token that
 * HtmlToMarkdown emits (and the editor's own color picker sets). Without this the color attribute is
 * silently dropped on serialise. The mark stays `textStyle` (so the Color extension's `color`
 * attribute still applies); only the token type differs (`colorMark`).
 */
const ColorTextStyle = TextStyle.extend({
	markdownTokenName: COLOR_MARK_TOKEN,

	markdownTokenizer: {
		name: COLOR_MARK_TOKEN,
		level: 'inline',

		start(src)
		{
			return findColorTokenStart(src);
		},

		tokenize(src, tokens, helpers)
		{
			lastTokenizedText = src;
			lastTokenizedTokens = tokens;
			const parsed = scanColorToken(src, tokens);
			if (!parsed)
			{
				return null;
			}

			return {
				type: COLOR_MARK_TOKEN,
				raw: parsed.raw,
				color: parsed.color,
				tokens: helpers.inlineTokens(parsed.inner),
			};
		},

		childTokens: [],
	},

	parseMarkdown(token, helpers)
	{
		const content = helpers.parseInline(token.tokens || []);
		// An unsafe/unknown color is stripped to its inner text - never applied as a style attribute.
		if (!isSafeColor(token.color))
		{
			return content;
		}

		// Apply this color only where a nested run has not already set one. ProseMirror allows a single
		// textStyle mark per text node (the color picker's setColor replaces, never stacks), so on a
		// nested `{color:A}...{color:B}x{/color}...{/color}` the inner color B must win for `x`. Returning
		// the already-marked node array (not applyMark) avoids the manager stacking a second textStyle.
		return applyColorToUnmarked(content, token.color);
	},

	renderMarkdown(node, helpers)
	{
		const inner = helpers.renderChildren(node.content ?? []);
		const color = node?.attrs?.color;
		// Only a safe color round-trips; any other textStyle attribute serialises to just its text.
		if (!isSafeColor(color))
		{
			return inner;
		}

		return `${COLOR_OPEN}${color}}${inner}${COLOR_CLOSE}`;
	},
});

// The stock start() of `++` and `==` searches the rest of the paragraph on every inline step.
const IndexedUnderline = Underline.extend({
	markdownTokenizer: withIndexedInlineStart(Underline.config.markdownTokenizer, '++'),
});

const IndexedHighlight = Highlight.extend({
	markdownTokenizer: withIndexedInlineStart(Highlight.config.markdownTokenizer, '=='),
});

export function createFormattingExtensions({ routerBase = '/note/' }: { routerBase?: string } = {}): Object[]
{
	return [
		Bold,
		Italic,
		Strike,
		IndexedUnderline,
		// Inline code opts out of spellcheck: tokens, passwords and connection strings are what
		// it usually holds.
		Code.extend({
			// Allow bold, italic, strike etc. to coexist with code mark (like GitHub).
			// Default '_' excludes ALL marks; 'code link' only prevents code-in-code
			// and link inside code (autolink would otherwise linkify URLs in code spans).
			excludes: 'code link',
		}).configure({ HTMLAttributes: { spellcheck: 'false' } }),
		CodeBlock,
		Blockquote,
		Callout,
		CalloutInputEnter,
		BulletList,
		CleanOrderedList,
		SafeListItem,
		LinearTaskList,
		TaskItem.configure({ nested: true }),
		CustomHorizontalRule,
		ColorTextStyle,
		Color.configure({ types: ['textStyle'] }),
		IndexedHighlight.configure({ multicolor: true }),
		Subscript,
		Superscript,
		Typography,
		LinkWithInputRule.configure({
			routerBase,
			openOnClick: false,
			autolink: true,
			enableClickSelection: false,
			validate: (href) => Boolean(sanitizeUrl(href)),
		}),
		TextAlign.configure({ types: ['heading', 'paragraph'] }),
	];
}
