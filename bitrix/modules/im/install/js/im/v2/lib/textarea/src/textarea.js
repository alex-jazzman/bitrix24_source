import { Parser } from 'im.v2.lib.parser';
import { Quote } from 'im.v2.lib.quote';
import { Utils } from 'im.v2.lib.utils';

export { ResizeManager } from './classes/resize-manager';

type InsertTextConfig = {
	text: string,
	withNewLine?: boolean,
	replace?: boolean
};

type InsertMentionConfig = {
	textToInsert: string,
	textToReplace?: string
};

const TAB = '\t';
const NEW_LINE = '\n';
const LETTER_CODE_PREFIX = 'Key';

// Markdown markers per decoration key. Must match the syntax accepted by the
// converter (im.v2.lib.parser markdown rules): Bold -> **, Italic -> * (not _),
// Strikethrough -> ~~, Code -> block fenced ```.
// Underline has no Markdown equivalent and stays BB [u] (handled as an exception).
const FENCE = '```';
const MarkdownMarker = {
	b: { left: '**', right: '**' },
	i: { left: '*', right: '*' },
	s: { left: '~~', right: '~~' },
	code: { left: `${FENCE}${NEW_LINE}`, right: `${NEW_LINE}${FENCE}` },
};

/* eslint-disable no-param-reassign */
export const Textarea = {
	prepareInlineQuote(textarea: HTMLTextAreaElement): string
	{
		const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
		if (!selectedText)
		{
			return textarea.value;
		}

		const quoteText = Parser.prepareQuote({}, selectedText);

		const textBefore = textarea.value.slice(0, textarea.selectionStart);
		const textAfter = textarea.value.slice(textarea.selectionEnd);

		return Quote.prepareInlineQuote(textBefore, textAfter, quoteText);
	},
	addTab(textarea: HTMLTextAreaElement): string
	{
		const newSelectionPosition = textarea.selectionStart + 1;

		const textBefore = textarea.value.slice(0, textarea.selectionStart);
		const textAfter = textarea.value.slice(textarea.selectionEnd);
		const textWithTab = `${textBefore}${TAB}${textAfter}`;

		textarea.value = textWithTab;
		textarea.selectionStart = newSelectionPosition;
		textarea.selectionEnd = newSelectionPosition;

		return textWithTab;
	},
	removeTab(textarea: HTMLTextAreaElement): string
	{
		const previousSymbol = textarea.value.slice(textarea.selectionStart - 1, textarea.selectionStart);
		if (previousSymbol !== TAB)
		{
			return textarea.value;
		}

		const newSelectionPosition = textarea.selectionStart - 1;

		const textBefore = textarea.value.slice(0, textarea.selectionStart - 1);
		const textAfter = textarea.value.slice(textarea.selectionEnd);
		const textWithoutTab = `${textBefore}${textAfter}`;

		textarea.value = textWithoutTab;
		textarea.selectionStart = newSelectionPosition;
		textarea.selectionEnd = newSelectionPosition;

		return textWithoutTab;
	},
	handleDecorationTag(
		textarea: HTMLTextAreaElement,
		decorationKey: 'KeyB' | 'KeyI' | 'KeyU' | 'KeyS' | 'code',
		useMarkdown: boolean = false,
	): string
	{
		decorationKey = decorationKey.replace(LETTER_CODE_PREFIX, '').toLowerCase();

		const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
		if (!selectedText)
		{
			return textarea.value;
		}

		const { left: LEFT_TAG, right: RIGHT_TAG } = this.getDecorationTags(decorationKey, useMarkdown);

		// Toggle-off accepts exactly the shape wrapSelection produces, so a second press restores
		// the original text whether one line or several were selected, with or without edge spaces.
		if (this.isWrappedSelection(selectedText, LEFT_TAG, RIGHT_TAG))
		{
			return this.replaceSelectionWith(textarea, this.unwrapSelection(selectedText, LEFT_TAG, RIGHT_TAG));
		}

		return this.applyWrapping(textarea, LEFT_TAG, RIGHT_TAG);
	},
	getDecorationTags(
		decorationKey: 'b' | 'i' | 'u' | 's' | 'code',
		useMarkdown: boolean = false,
	): { left: string, right: string }
	{
		// Underline is the only decoration without a Markdown equivalent — keep BB [u].
		if (useMarkdown && decorationKey !== 'u' && MarkdownMarker[decorationKey])
		{
			return MarkdownMarker[decorationKey];
		}

		return { left: `[${decorationKey}]`, right: `[/${decorationKey}]` };
	},
	// Guards toggle-off against marker prefix collisions. A single-character marker
	// can be a prefix of a longer marker built from the same character: Italic `*`
	// is a prefix of Bold `**`. Without this guard, Italic on a selected `**bold**`
	// sees a leading/trailing `*`, treats it as already-italic and strips ONE `*`
	// per side → `*bold*`, destroying the bold.
	//
	// The guard fires ONLY for single-character symmetric markers (Italic `*`). The
	// selection carries that marker when the run of marker characters on each side is
	// odd: `*x*` is italic and `***x***` is bold italic, so Italic strips one `*` per
	// side (`***x***` → `**x**`); `**x**` is bold only, so Italic NESTS (`***x***`).
	// Nesting into an odd run instead (`****x****`) is markup the converter cannot
	// pair, and the second press would not restore the text.
	//
	// Multi-character markers (Bold `**`, Strike `~~`, fenced code, all BB tags) are
	// left untouched: stripping `**` off `***x***` correctly leaves italic `*x*`, and
	// there is no shorter same-character marker that `~~`/`**` could be mistaken for.
	isExactMarkerWrap(selectedText: string, leftTag: string, rightTag: string): boolean
	{
		const isSingleCharSymmetricMarker = (
			leftTag.length === 1
			&& rightTag.length === 1
			&& leftTag === rightTag
		);
		if (!isSingleCharSymmetricMarker)
		{
			return true;
		}

		const markerChar = leftTag;
		const inner = selectedText.slice(leftTag.length, selectedText.length - rightTag.length);
		if (inner === '')
		{
			return true;
		}

		let leadingRun = 0;
		while (leadingRun < selectedText.length && selectedText[leadingRun] === markerChar)
		{
			leadingRun++;
		}

		let trailingRun = 0;
		while (trailingRun < selectedText.length && selectedText[selectedText.length - 1 - trailingRun] === markerChar)
		{
			trailingRun++;
		}

		return leadingRun % 2 === 1 && trailingRun % 2 === 1;
	},
	addNewLine(textarea: HTMLTextAreaElement): string
	{
		const newSelectionPosition = textarea.selectionStart + 1;

		const textBefore = textarea.value.slice(0, textarea.selectionStart);
		const textAfter = textarea.value.slice(textarea.selectionEnd);
		const textWithNewLine = `${textBefore}${NEW_LINE}${textAfter}`;

		textarea.value = textWithNewLine;
		textarea.selectionStart = newSelectionPosition;
		textarea.selectionEnd = newSelectionPosition;

		return textWithNewLine;
	},
	insertText(textarea: HTMLTextAreaElement, config: InsertTextConfig = {}): string
	{
		const { text, withNewLine = false, replace = false } = config;
		const newSelectionPosition: number = textarea.selectionStart + text.length + 1;
		let resultText = '';

		if (replace)
		{
			resultText = '';
			textarea.value = '';
			textarea.selectionStart = 0;
			textarea.selectionEnd = 0;
		}

		if (textarea.value.length === 0)
		{
			resultText = text;
		}
		else
		{
			const textBefore = textarea.value.slice(0, textarea.selectionStart);
			const textAfter = textarea.value.slice(textarea.selectionEnd);
			resultText = withNewLine ? `${textarea.value}${NEW_LINE}${text}` : `${textBefore} ${text} ${textAfter}`;
		}

		textarea.focus({ preventScroll: true });
		textarea.value = resultText;
		textarea.selectionStart = newSelectionPosition;
		textarea.selectionEnd = newSelectionPosition;

		return resultText;
	},
	// the counterpart of the replacing branch of insertMention: the query is taken out of the field
	// and nothing takes its place, so a suppressed pick leaves the text as it was before typing it
	removeTextBeforeCursor(textarea: HTMLTextAreaElement, textToRemove: string): string
	{
		const textBefore = textarea.value.slice(0, textarea.selectionStart - textToRemove.length);
		const textAfter = textarea.value.slice(textarea.selectionStart);
		const resultText = `${textBefore}${textAfter}`;

		textarea.value = resultText;
		textarea.selectionStart = textBefore.length;
		textarea.selectionEnd = textBefore.length;

		return resultText;
	},
	insertMention(textarea: HTMLTextAreaElement, config: InsertMentionConfig = {}): string
	{
		const { textToInsert, textToReplace = '' } = config;
		const isMentionWithSymbol = textToReplace.length > 0;
		let resultText = '';
		let newSelectionPosition = textarea.selectionStart + textToInsert.length + 1;

		if (isMentionWithSymbol)
		{
			newSelectionPosition -= textToReplace.length;
			const textBefore = textarea.value.slice(0, textarea.selectionStart - textToReplace.length);
			const textAfter = textarea.value.slice(textarea.selectionStart);
			resultText = `${textBefore}${textToInsert} ${textAfter}`;
		}
		else
		{
			const textBefore = textarea.value.slice(0, textarea.selectionStart);
			const textAfter = textarea.value.slice(textarea.selectionEnd);
			const separator = (textBefore.length > 0 && !(/\s$/).test(textBefore)) ? ' ' : '';

			resultText = `${textBefore}${separator}${textToInsert} ${textAfter}`;
			newSelectionPosition += separator.length;
		}

		textarea.focus({ preventScroll: true });
		textarea.value = resultText;
		textarea.selectionStart = newSelectionPosition;
		textarea.selectionEnd = newSelectionPosition;

		return resultText;
	},
	addUrlTag(textarea: HTMLTextAreaElement, linkUrl: string, useMarkdown: boolean = false): string
	{
		// A whitespace-only selection has no link text: the URL takes its place and the caret lands after it,
		// as a paste over it would. A URL left selected would be replaced by the next typed character.
		const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
		if (selectedText !== '' && selectedText.trim() === '' && Utils.text.checkUrl(linkUrl))
		{
			const result = this.replaceSelectionWith(textarea, linkUrl);
			textarea.selectionStart = textarea.selectionEnd;

			return result;
		}

		if (!this.shouldHandleUrl(textarea, linkUrl, useMarkdown))
		{
			return textarea.value;
		}

		return this.applyUrlWrapping(textarea, linkUrl, useMarkdown);
	},
	handlePasteUrl(textarea: HTMLTextAreaElement, event: ClipboardEvent, useMarkdown: boolean = false): string
	{
		const pastedLinkUrl = event.clipboardData?.getData('text/plain');

		if (!this.shouldHandleUrl(textarea, pastedLinkUrl, useMarkdown))
		{
			return textarea.value;
		}

		event.preventDefault();

		return this.applyUrlWrapping(textarea, pastedLinkUrl, useMarkdown);
	},
	shouldHandleUrl(textarea: HTMLTextAreaElement, linkUrl: string, useMarkdown: boolean = false): boolean
	{
		const { value, selectionStart, selectionEnd } = textarea;
		const selectedText = value.slice(selectionStart, selectionEnd);
		const isUrl = Utils.text.checkUrl(linkUrl);

		// A whitespace-only selection has no link text: a paste over it stays a plain paste.
		if (!isUrl || selectedText.trim() === '')
		{
			return false;
		}

		// The [text](url) guard only makes sense in markdown mode, where such a run is a real link:
		// a selection already inside one must fall through to a normal paste (replace the url) rather
		// than nest a second link. In BBCode mode [text](url) is literal text — applyUrlWrapping emits
		// [URL=...] tags — so it must still be wrappable; never suppress it there.
		if (useMarkdown && this.isSelectionInsideMarkdownLink(value, selectionStart, selectionEnd))
		{
			return false;
		}

		return true;
	},
	// Whether [selectionStart, selectionEnd] sits inside a [text](url). A forward scan (no regex)
	// keeps this O(value length) — a bracket-heavy paste with unclosed "[" or "(" cannot trigger
	// the catastrophic backtracking a greedy /\[[^\]]*]\([^)]*\)/ would. The url part is walked
	// tracking paren depth, so links whose url itself contains balanced parens (e.g. the markdown
	// rule captures `https://ru.wikipedia.org/wiki/Foo_(bar)` whole) are matched to their real end.
	isSelectionInsideMarkdownLink(value: string, selectionStart: number, selectionEnd: number): boolean
	{
		let open = value.indexOf('[');
		while (open !== -1)
		{
			const textClose = value.indexOf(']', open + 1);
			if (textClose === -1)
			{
				break;
			}

			if (value[textClose + 1] !== '(')
			{
				open = value.indexOf('[', textClose + 1);
				continue;
			}

			// Walk the url; it never contains whitespace, and closes on the balanced ")". The parser's
			// link grammar excludes the whole \s category ([^\s()]), so break on ANY Unicode whitespace
			// (nbsp, ideographic space, …) — otherwise the guard would treat a run the parser rejects as
			// a link and wrongly suppress wrapping.
			let depth = 1;
			let cursor = textClose + 2;
			while (cursor < value.length && depth > 0)
			{
				const char = value[cursor];
				if (/\s/.test(char))
				{
					break;
				}
				if (char === '(')
				{
					depth++;
				}
				else if (char === ')')
				{
					depth--;
				}
				cursor++;
			}

			// depth === 0 means cursor is one past the closing ")" of a complete [text](url).
			if (depth === 0 && selectionStart >= open && selectionEnd <= cursor)
			{
				return true;
			}

			open = value.indexOf('[', cursor);
		}

		return false;
	},
	applyUrlWrapping(textarea: HTMLTextAreaElement, linkUrl: string, useMarkdown: boolean = false): string
	{
		if (useMarkdown)
		{
			return this.applyMarkdownUrlWrapping(textarea, linkUrl);
		}

		const LEFT_TAG = `[URL=${linkUrl}]`;
		const RIGHT_TAG = '[/URL]';

		return this.applyWrapping(textarea, LEFT_TAG, RIGHT_TAG);
	},
	// Markdown links are asymmetric — [text](url) — so the generic symmetric
	// applyWrapping cannot be reused. Selection becomes the link text, the URL
	// goes into the parenthesised part; edge whitespace stays outside, as in wrapUnit.
	applyMarkdownUrlWrapping(textarea: HTMLTextAreaElement, linkUrl: string): string
	{
		const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
		const { leading, trailing } = this.getEdgeWhitespace(selectedText);
		const linkText = selectedText.trim();

		const textBefore = `${textarea.value.slice(0, textarea.selectionStart)}${leading}`;
		const textAfter = `${trailing}${textarea.value.slice(textarea.selectionEnd)}`;

		const LEFT_TAG = '[';
		const middle = `](${linkUrl})`;

		const newSelectionStart = textBefore.length + LEFT_TAG.length;
		const newSelectionEnd = newSelectionStart + linkText.length;

		const textWithLink = `${textBefore}${LEFT_TAG}${linkText}${middle}${textAfter}`;

		textarea.value = textWithLink;
		textarea.selectionStart = newSelectionStart;
		textarea.selectionEnd = newSelectionEnd;

		return textWithLink;
	},
	applyWrapping(textarea: HTMLTextAreaElement, leftTag: string, rightTag: string): string
	{
		const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);

		return this.replaceSelectionWith(textarea, this.wrapSelection(selectedText, leftTag, rightTag));
	},
	// Splices new text over the current selection and keeps the whole result selected.
	replaceSelectionWith(textarea: HTMLTextAreaElement, newSelectionText: string): string
	{
		const newSelectionStart = textarea.selectionStart;
		const newSelectionEnd = textarea.selectionStart + newSelectionText.length;

		const textBefore = textarea.value.slice(0, textarea.selectionStart);
		const textAfter = textarea.value.slice(textarea.selectionEnd);
		const result = `${textBefore}${newSelectionText}${textAfter}`;

		textarea.value = result;
		textarea.selectionStart = newSelectionStart;
		textarea.selectionEnd = newSelectionEnd;

		return result;
	},
	// A marker that wraps each line of a multiline selection separately. Only the symmetric
	// Markdown inline markers (Bold **, Italic *, Strike ~~) qualify: in im.v2.lib.parser the
	// Bold and Strike rules (markdown/rules/inline-rules.js) match with `.` and no `s` flag, and
	// the Italic * scanner (markdown/utils/asterisk-italic-scanner.js) does not cross a line
	// break either, so a single pair cannot span a line break. BB tags ([b], [code], [URL=…])
	// and the fenced-code marker render across newlines as one block and must NOT be split —
	// a per-line [code] would become several separate code blocks, changing the meaning.
	isPerLineMarker(leftTag: string, rightTag: string): boolean
	{
		const isBlockMarker = leftTag.includes(NEW_LINE) || rightTag.includes(NEW_LINE);

		return !isBlockMarker && leftTag === rightTag && ['**', '*', '~~'].includes(leftTag);
	},
	// One formatting mechanism for every way the field wraps a selection (toolbar buttons, their
	// hotkeys, the BB link). The selection is split into units: each line for per-line markers
	// (see isPerLineMarker), the whole selection otherwise. Whitespace at a unit's edges stays
	// outside the markers, so `text ` becomes `*text* ` — the converter (like CommonMark) leaves
	// `*text *` as literal asterisks. Code is the exception: its whitespace is content, so the
	// selection is wrapped as is. A whitespace-only selection is left unchanged.
	wrapSelection(selectedText: string, leftTag: string, rightTag: string): string
	{
		if (selectedText.trim() === '')
		{
			return selectedText;
		}

		if (this.isCodeMarker(leftTag))
		{
			return `${leftTag}${selectedText}${rightTag}`;
		}

		return this.splitIntoUnits(selectedText, leftTag, rightTag)
			.map((unit) => this.wrapUnit(unit, leftTag, rightTag))
			.join(NEW_LINE);
	},
	// Symmetric counterpart of wrapSelection: strips the marker from every wrapped unit so the
	// selection toggles cleanly back to its original text.
	unwrapSelection(selectedText: string, leftTag: string, rightTag: string): string
	{
		return this.splitIntoUnits(selectedText, leftTag, rightTag)
			.map((unit) => this.unwrapUnit(unit, leftTag, rightTag))
			.join(NEW_LINE);
	},
	// True when every non-blank unit of the selection is exactly wrapped by the marker (the
	// shape wrapSelection produces). Blank lines are ignored; at least one wrapped unit is
	// required so an unwrapped selection is not mistaken for a wrapped one.
	isWrappedSelection(selectedText: string, leftTag: string, rightTag: string): boolean
	{
		const units = this.splitIntoUnits(selectedText, leftTag, rightTag);
		let hasWrappedUnit = false;

		for (const unit of units)
		{
			const trimmed = unit.trim();
			if (trimmed === '')
			{
				continue;
			}

			if (!this.isUnitWrapped(trimmed, leftTag, rightTag))
			{
				return false;
			}

			hasWrappedUnit = true;
		}

		return hasWrappedUnit;
	},
	splitIntoUnits(selectedText: string, leftTag: string, rightTag: string): string[]
	{
		return this.isPerLineMarker(leftTag, rightTag) ? selectedText.split(NEW_LINE) : [selectedText];
	},
	isCodeMarker(leftTag: string): boolean
	{
		return leftTag === MarkdownMarker.code.left || leftTag.toLowerCase() === '[code]';
	},
	// BB tags are case-insensitive: [B]…[/B] toggles off like [b]…[/b].
	isUnitWrapped(trimmedUnit: string, leftTag: string, rightTag: string): boolean
	{
		const unit = trimmedUnit.toLowerCase();

		return (
			unit.startsWith(leftTag.toLowerCase())
			&& unit.endsWith(rightTag.toLowerCase())
			&& trimmedUnit.length >= leftTag.length + rightTag.length
			&& this.isExactMarkerWrap(trimmedUnit, leftTag, rightTag)
		);
	},
	wrapUnit(unit: string, leftTag: string, rightTag: string): string
	{
		const trimmed = unit.trim();
		if (trimmed === '')
		{
			return unit;
		}

		const { leading, trailing } = this.getEdgeWhitespace(unit);

		return `${leading}${leftTag}${trimmed}${rightTag}${trailing}`;
	},
	// Inverse of wrapUnit: removes the marker pair from a wrapped unit, keeping its surrounding
	// whitespace. A unit that is not exactly wrapped is returned unchanged.
	unwrapUnit(unit: string, leftTag: string, rightTag: string): string
	{
		const trimmed = unit.trim();
		if (trimmed === '' || !this.isUnitWrapped(trimmed, leftTag, rightTag))
		{
			return unit;
		}

		const { leading, trailing } = this.getEdgeWhitespace(unit);
		const inner = trimmed.slice(leftTag.length, trimmed.length - rightTag.length);

		return `${leading}${inner}${trailing}`;
	},
	getEdgeWhitespace(text: string): { leading: string, trailing: string }
	{
		return {
			leading: text.slice(0, text.length - text.trimStart().length),
			trailing: text.slice(text.trimEnd().length),
		};
	},
};
