/**
 * @module note/kb/src/page-models
 */
jn.define('note/kb/src/page-models', (require, exports, module) => {
	// The shell does not trust the page: whatever it sends, only the fields of the contract go further,
	// by the same rules the page itself shapes them (`note.ui.mobile-bridge`, `normalizeSheet`).
	const SHEET_KINDS = Object.freeze(['menu', 'confirm', 'toc', 'input']);
	const MIN_TOC_LEVEL = 1;
	const MAX_TOC_LEVEL = 6;
	const MAX_HEADER_BUTTONS = 5;
	const MAX_TOAST_LENGTH = 500;
	const TOAST_DEFAULT_DURATION = 4;
	const TOAST_MIN_DURATION = 2;
	const TOAST_MAX_DURATION = 10;
	const ITEM_FLAGS = Object.freeze(['destructive', 'selected', 'disabled', 'arrow']);
	const MAX_EMOJI_LENGTH = 16;
	const MAX_INPUT_LENGTH = 255;

	function isPlainObject(value)
	{
		if (value === null || typeof value !== 'object')
		{
			return false;
		}

		const proto = Object.getPrototypeOf(value);

		return proto === null || proto === Object.prototype;
	}

	function isFiniteNumber(value)
	{
		return typeof value === 'number' && Number.isFinite(value);
	}

	function readText(value)
	{
		return typeof value === 'string' ? value.trim() : '';
	}

	function readId(value)
	{
		return isFiniteNumber(value) ? String(value) : readText(value);
	}

	function readList(value)
	{
		return Array.isArray(value) ? value : [];
	}

	function pickText(key, value)
	{
		const text = readText(value);

		return text === '' ? {} : { [key]: text };
	}

	// A glyph without a title has nothing to stand before, so it is dropped.
	function pickTitleGlyph(input, title)
	{
		if (title === '' || !isPlainObject(input))
		{
			return {};
		}

		const emoji = readText(input.emoji);
		if (emoji !== '' && emoji.length <= MAX_EMOJI_LENGTH)
		{
			return { titleGlyph: { emoji } };
		}

		const icon = readText(input.icon);

		return icon === '' ? {} : { titleGlyph: { icon } };
	}

	function pickFlags(input, flags)
	{
		return Object.fromEntries(
			flags.filter((flag) => input[flag] === true).map((flag) => [flag, true]),
		);
	}

	// The shell answers with the id, so an entry without a title or an id cannot be shown or chosen.
	function readEntryBase(input)
	{
		if (!isPlainObject(input))
		{
			return null;
		}

		const id = readId(input.id);
		const title = readText(input.title);

		return id === '' || title === '' ? null : { id, title };
	}

	function parseItem(input)
	{
		const item = readEntryBase(input);

		return item === null ? null : {
			...item,
			...pickText('icon', input.icon),
			...pickText('subtitle', input.subtitle),
			...pickFlags(input, ITEM_FLAGS),
		};
	}

	function parseSection(input, index)
	{
		if (!isPlainObject(input))
		{
			return null;
		}

		const items = readList(input.items).map((item) => parseItem(item)).filter(Boolean);
		if (items.length === 0)
		{
			return null;
		}

		const id = readId(input.id);

		return { id: id === '' ? `section-${index}` : id, ...pickText('title', input.title), items };
	}

	function parseTile(input)
	{
		const tile = readEntryBase(input);

		return tile === null ? null : { ...tile, ...pickText('icon', input.icon) };
	}

	function readTocLevel(value)
	{
		const level = Math.round(Number(value));
		if (!Number.isFinite(level))
		{
			return MIN_TOC_LEVEL;
		}

		return Math.min(MAX_TOC_LEVEL, Math.max(MIN_TOC_LEVEL, level));
	}

	function parseTocItem(input)
	{
		const entry = readEntryBase(input);
		if (entry === null)
		{
			return null;
		}

		return { id: entry.id, level: readTocLevel(input.level), title: entry.title, ...pickFlags(input, ['current']) };
	}

	function parseToggle(input)
	{
		if (!isPlainObject(input))
		{
			return null;
		}

		const label = readText(input.label);

		return label === '' ? null : { label, value: input.value === true };
	}

	function readMenu(input)
	{
		const sections = readList(input.sections)
			.map((section, index) => parseSection(section, index))
			.filter(Boolean)
		;
		const tiles = readList(input.tiles).map((tile) => parseTile(tile)).filter(Boolean);
		if (sections.length === 0 && tiles.length === 0)
		{
			return null;
		}
		const info = isPlainObject(input.info) ? readText(input.info.text) : '';

		return {
			...(info === '' ? {} : { info: { text: info } }),
			...(sections.length > 0 ? { sections } : {}),
			...(tiles.length > 0 ? { tiles } : {}),
		};
	}

	function readConfirm(input)
	{
		const confirm = input.confirm;
		if (!isPlainObject(confirm))
		{
			return null;
		}

		const message = readText(confirm.message);
		const confirmLabel = readText(confirm.confirmLabel);
		if (message === '' || confirmLabel === '')
		{
			return null;
		}

		return {
			confirm: {
				message,
				toggle: parseToggle(confirm.toggle),
				confirmLabel,
				...pickFlags(confirm, ['destructive']),
			},
		};
	}

	function readToc(input)
	{
		const toc = isPlainObject(input.toc) ? input.toc : {};
		const items = readList(toc.items).map((item) => parseTocItem(item)).filter(Boolean);

		return items.length === 0 ? null : { toc: { items } };
	}

	// The value is kept as the page sent it: the reader starts from the name as it stands.
	function readInput(input)
	{
		if (!isPlainObject(input.input))
		{
			return null;
		}

		const { value, maxLength } = input.input;
		const limit = Number.isInteger(maxLength) && maxLength > 0
			? Math.min(maxLength, MAX_INPUT_LENGTH)
			: MAX_INPUT_LENGTH
		;

		return {
			input: {
				value: typeof value === 'string' ? value.slice(0, limit) : '',
				maxLength: limit,
				...pickText('placeholder', input.input.placeholder),
				...pickText('submitLabel', input.input.submitLabel),
			},
		};
	}

	const BODY_READERS = Object.freeze({
		menu: readMenu,
		confirm: readConfirm,
		toc: readToc,
		input: readInput,
	});

	/**
	 * @param {*} data of `note:sheet:open`
	 * @return {?NoteKbSheet}
	 */
	function parseSheet(data)
	{
		if (!isPlainObject(data) || !SHEET_KINDS.includes(data.kind))
		{
			return null;
		}

		const sheetId = readText(data.sheetId);
		const body = sheetId === '' ? null : BODY_READERS[data.kind](data);
		if (body === null)
		{
			return null;
		}

		return {
			sheetId,
			kind: data.kind,
			...pickText('title', data.title),
			...pickText('subtitle', data.subtitle),
			...(data.kind === 'menu' ? pickTitleGlyph(data.titleGlyph, readText(data.title)) : {}),
			...body,
		};
	}

	/**
	 * @param {*} data of `note:sheet:close`
	 * @return {?{sheetId: string}}
	 */
	function parseSheetClose(data)
	{
		const sheetId = isPlainObject(data) ? readText(data.sheetId) : '';

		return sheetId === '' ? null : { sheetId };
	}

	function parseHeaderButton(input)
	{
		if (!isPlainObject(input))
		{
			return null;
		}

		const id = readId(input.id);
		const label = readText(input.label);
		if (id === '' || label === '')
		{
			return null;
		}

		return {
			id,
			icon: readText(input.icon),
			label,
			active: input.active === true,
			disabled: input.disabled === true,
		};
	}

	/**
	 * @param {*} data of `note:header:set`
	 * @return {?NoteKbHeader} a header without a title keeps the default one of the shell, an empty one is empty
	 */
	function parseHeader(data)
	{
		if (!isPlainObject(data))
		{
			return null;
		}

		const buttons = readList(data.buttons)
			.map((button) => parseHeaderButton(button))
			.filter(Boolean)
			.slice(0, MAX_HEADER_BUTTONS)
		;

		return typeof data.title === 'string' ? { title: data.title.trim(), buttons } : { buttons };
	}

	function readDuration(value)
	{
		if (!isFiniteNumber(value))
		{
			return TOAST_DEFAULT_DURATION;
		}

		return Math.min(TOAST_MAX_DURATION, Math.max(TOAST_MIN_DURATION, Math.ceil(value)));
	}

	function parseToastAction(input)
	{
		const action = readEntryBase(input);

		return action === null ? null : { id: action.id, title: action.title };
	}

	/**
	 * The message is plain text and stays as it came: no markup of the page is read by the shell.
	 *
	 * @param {*} data of `note:toast:show`
	 * @return {?NoteKbToast}
	 */
	function parseToast(data)
	{
		if (!isPlainObject(data))
		{
			return null;
		}

		const toastId = readText(data.toastId);
		const message = readText(data.message).slice(0, MAX_TOAST_LENGTH).trim();
		if (toastId === '' || message === '')
		{
			return null;
		}

		return {
			toastId,
			message,
			kind: data.kind === 'error' ? 'error' : 'info',
			action: parseToastAction(data.action),
			duration: readDuration(data.duration),
		};
	}

	module.exports = {
		parseSheet,
		parseSheetClose,
		parseHeader,
		parseToast,
	};
});
