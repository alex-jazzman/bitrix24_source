/**
 * @module im/messenger/lib/transcript-text
 */
jn.define('im/messenger/lib/transcript-text', (require, exports, module) => {
	const { Type } = require('type');

	const TRANSCRIPT_FOOTNOTE_MARKER = '____________';
	const TRANSCRIPT_FOOTNOTE_DIVIDER = `\n\n${TRANSCRIPT_FOOTNOTE_MARKER}\n\n`;
	const DISPLAY_FOOTNOTE = new RegExp(`${TRANSCRIPT_FOOTNOTE_MARKER}[\\S\\s]*$`);

	// Port of Bitrix\Im\V2\Integration\AI\Transcription\Util\EmotionParser. The blocks and the tags are
	// read left to right instead of by one pattern each: a pattern of the shape the server uses walks
	// back over the whitespace and over the value of every tag it fails to close, which grows as the
	// square of the length - a recognized voice message of a few kilobytes froze the JS thread for
	// seconds. Every reader below leaves a place it has read once and never returns to it.
	const EMOTION_OPEN_TAG_NAME = /\[(?:(i)]|color=|size=)/iy;
	const EMOTION_CLOSE_TAG = /\[\/(?:color|i|size)]/iy;
	const EMOTION_LABEL_LIMIT = 128;
	const LABEL_STOP_CHARACTER = /[\n\r[\]]/;
	const WHITESPACE_CHARACTER = /\s/;
	const LINE_BREAK_TAG = /\[br\s*\/?]/gi;
	const FORMATTING_TAG_NAME = /\[(?!br\b)\/?[a-z]+/iy;
	const EXTRA_BLANK_LINES = /\n{3,}/g;

	/**
	 * @desc A tag value runs up to the nearest closing bracket, and the readers ask for it at places
	 * that only move forward, so the search never starts over from the beginning of the text.
	 * @param {string} text
	 * @return {function(number): number}
	 */
	function createCloseBracketCursor(text)
	{
		let bracketIndex = text.indexOf(']');

		return (index) => {
			if (bracketIndex !== -1 && bracketIndex < index)
			{
				bracketIndex = text.indexOf(']', index);
			}

			return bracketIndex;
		};
	}

	/**
	 * @param {string} text
	 * @param {number} index
	 * @return {number}
	 */
	function skipWhitespace(text, index)
	{
		let position = index;
		while (position < text.length && WHITESPACE_CHARACTER.test(text[position]))
		{
			position++;
		}

		return position;
	}

	/**
	 * @param {string} text
	 * @param {number} index
	 * @return {number} index right after the tag, or -1
	 */
	function readCloseTagEnd(text, index)
	{
		EMOTION_CLOSE_TAG.lastIndex = index;

		return EMOTION_CLOSE_TAG.test(text) ? EMOTION_CLOSE_TAG.lastIndex : -1;
	}

	/**
	 * @param {string} text
	 * @param {number} index
	 * @param {function(number): number} findCloseBracket
	 * @return {number} index right after the tag, or -1
	 */
	function readOpenTagEnd(text, index, findCloseBracket)
	{
		EMOTION_OPEN_TAG_NAME.lastIndex = index;
		const tagName = EMOTION_OPEN_TAG_NAME.exec(text);
		if (tagName === null)
		{
			return -1;
		}

		if (tagName[1] !== undefined)
		{
			return EMOTION_OPEN_TAG_NAME.lastIndex;
		}

		const valueStart = EMOTION_OPEN_TAG_NAME.lastIndex;
		const closeBracket = findCloseBracket(valueStart);

		// the value of the server pattern takes at least one character
		return closeBracket > valueStart ? closeBracket + 1 : -1;
	}

	/**
	 * @param {string} text
	 * @param {number} index
	 * @param {function(number): number} findCloseBracket
	 * @return {number} index right after the last tag of the run, or -1
	 */
	function readOpenTagRunEnd(text, index, findCloseBracket)
	{
		let runEnd = readOpenTagEnd(text, index, findCloseBracket);
		if (runEnd === -1)
		{
			return -1;
		}

		let nextTagEnd = readOpenTagEnd(text, skipWhitespace(text, runEnd), findCloseBracket);
		while (nextTagEnd !== -1)
		{
			runEnd = nextTagEnd;
			nextTagEnd = readOpenTagEnd(text, skipWhitespace(text, runEnd), findCloseBracket);
		}

		return runEnd;
	}

	/**
	 * @desc The run takes the whitespace behind its last tag with it, the way the server pattern does.
	 * @param {string} text
	 * @param {number} index
	 * @return {number}
	 */
	function readCloseTagRunEnd(text, index)
	{
		let blockEnd = skipWhitespace(text, readCloseTagEnd(text, index));
		let nextTagEnd = readCloseTagEnd(text, blockEnd);
		while (nextTagEnd !== -1)
		{
			blockEnd = skipWhitespace(text, nextTagEnd);
			nextTagEnd = readCloseTagEnd(text, blockEnd);
		}

		return blockEnd;
	}

	/**
	 * @param {string} text
	 * @param {number} from
	 * @param {number} to
	 * @return {boolean}
	 */
	function hasStopCharacter(text, from, to)
	{
		for (let position = from; position < to; position++)
		{
			if (LABEL_STOP_CHARACTER.test(text[position]))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * @desc The label is at least one character long and carries neither a square bracket nor a line
	 * break. A closing tag standing right after the open run therefore borrows the label from the
	 * whitespace between them - the same character the server pattern gives back on backtracking.
	 * @param {string} text
	 * @param {number} openTagRunEnd
	 * @param {number} labelStart
	 * @param {number} closeTagRunStart
	 * @return {boolean}
	 */
	function hasLabel(text, openTagRunEnd, labelStart, closeTagRunStart)
	{
		if (closeTagRunStart === labelStart)
		{
			for (let position = labelStart - 1; position >= openTagRunEnd; position--)
			{
				if (text[position] !== '\r' && text[position] !== '\n')
				{
					return true;
				}
			}

			return false;
		}

		let labelEnd = closeTagRunStart;
		while (labelEnd > labelStart + 1 && WHITESPACE_CHARACTER.test(text[labelEnd - 1]))
		{
			labelEnd--;
		}

		return labelEnd - labelStart <= EMOTION_LABEL_LIMIT && !hasStopCharacter(text, labelStart, labelEnd);
	}

	/**
	 * @param {string} text
	 * @param {number} openTagRunEnd
	 * @return {number} index right after the block, or -1 when the tag run opens no block
	 */
	function readBlockEnd(text, openTagRunEnd)
	{
		const labelStart = skipWhitespace(text, openTagRunEnd);
		const closeTagRunStart = text.indexOf('[', labelStart);
		if (closeTagRunStart === -1 || readCloseTagEnd(text, closeTagRunStart) === -1)
		{
			return -1;
		}

		if (!hasLabel(text, openTagRunEnd, labelStart, closeTagRunStart))
		{
			return -1;
		}

		return readCloseTagRunEnd(text, closeTagRunStart);
	}

	/**
	 * @param {string} text
	 * @return {string}
	 */
	function stripEmotionBlocks(text)
	{
		const findCloseBracket = createCloseBracketCursor(text);
		let speech = '';
		let copiedTo = 0;
		let tagStart = text.indexOf('[');

		while (tagStart !== -1)
		{
			const openTagRunEnd = readOpenTagRunEnd(text, tagStart, findCloseBracket);
			if (openTagRunEnd === -1)
			{
				tagStart = text.indexOf('[', tagStart + 1);
				continue;
			}

			const blockEnd = readBlockEnd(text, openTagRunEnd);
			if (blockEnd === -1)
			{
				// every tag of the run opens the same run, so none of them opens a block either
				tagStart = text.indexOf('[', openTagRunEnd);
				continue;
			}

			let blockStart = tagStart;
			while (blockStart > copiedTo && WHITESPACE_CHARACTER.test(text[blockStart - 1]))
			{
				blockStart--;
			}

			speech += text.slice(copiedTo, blockStart);
			copiedTo = blockEnd;
			tagStart = text.indexOf('[', blockEnd);
		}

		return copiedTo === 0 ? text : speech + text.slice(copiedTo);
	}

	/**
	 * @param {string} text
	 * @param {number} index
	 * @param {function(number): number} findCloseBracket
	 * @return {number} index right after the tag, or -1
	 */
	function readFormattingTagEnd(text, index, findCloseBracket)
	{
		FORMATTING_TAG_NAME.lastIndex = index;
		if (!FORMATTING_TAG_NAME.test(text))
		{
			return -1;
		}

		const nameEnd = FORMATTING_TAG_NAME.lastIndex;
		if (text[nameEnd] === ']')
		{
			return nameEnd + 1;
		}

		if (text[nameEnd] !== '=')
		{
			return -1;
		}

		const closeBracket = findCloseBracket(nameEnd + 1);

		return closeBracket > nameEnd + 1 ? closeBracket + 1 : -1;
	}

	/**
	 * @param {string} text
	 * @return {string}
	 */
	function removeFormattingTags(text)
	{
		const findCloseBracket = createCloseBracketCursor(text);
		let speech = '';
		let copiedTo = 0;
		let tagStart = text.indexOf('[');

		while (tagStart !== -1)
		{
			const tagEnd = readFormattingTagEnd(text, tagStart, findCloseBracket);
			if (tagEnd === -1)
			{
				tagStart = text.indexOf('[', tagStart + 1);
				continue;
			}

			speech += text.slice(copiedTo, tagStart);
			copiedTo = tagEnd;
			tagStart = text.indexOf('[', tagEnd);
		}

		return copiedTo === 0 ? text : speech + text.slice(copiedTo);
	}

	/**
	 * @param {string} text
	 * @return {string}
	 */
	function removeSpaceBeforeLineBreak(text)
	{
		const lines = text.split('\n');

		for (let index = 0; index < lines.length - 1; index++)
		{
			const line = lines[index];
			let lineEnd = line.length;
			while (lineEnd > 0 && (line[lineEnd - 1] === ' ' || line[lineEnd - 1] === '\t'))
			{
				lineEnd--;
			}

			lines[index] = line.slice(0, lineEnd);
		}

		return lines.join('\n');
	}

	/**
	 * @param {*} text
	 * @return {*}
	 */
	function prepareTranscriptTextForClipboard(text)
	{
		if (!Type.isString(text))
		{
			return text;
		}

		const speech = stripEmotionBlocks(text.replace(DISPLAY_FOOTNOTE, ''));

		// Trimming is wider here than on the server: it also drops a no-break space, a BOM and unicode
		// spaces. Kept on purpose, the clipboard gets the speech and not the whitespace left around it.
		return removeSpaceBeforeLineBreak(removeFormattingTags(speech.replaceAll(LINE_BREAK_TAG, '\n')))
			.replaceAll(EXTRA_BLANK_LINES, '\n\n')
			.trim()
		;
	}

	module.exports = {
		prepareTranscriptTextForClipboard,
		TRANSCRIPT_FOOTNOTE_MARKER,
		TRANSCRIPT_FOOTNOTE_DIVIDER,
	};
});
