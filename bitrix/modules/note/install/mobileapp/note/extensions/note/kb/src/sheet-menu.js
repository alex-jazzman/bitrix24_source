/**
 * @module note/kb/src/sheet-menu
 */
jn.define('note/kb/src/sheet-menu', (require, exports, module) => {
	const { resolveNoteIcon } = require('note/kb/src/icons');

	// Not from the generator of the screen: `ContextMenu` appends `_CONTEXT_MENU` itself,
	// and accio looks for `NOTE_KB_SHEET_CONTEXT_MENU`.
	const SHEET_TEST_ID = 'NOTE_KB_SHEET';
	const MEDIUM_POSITION_PERCENT = 82;

	/**
	 * The ready text of the information block of the menu; it takes the place of the subtitle.
	 *
	 * @param {NoteKbSheet} sheet
	 * @return {string}
	 */
	function getMenuInfo(sheet)
	{
		return sheet.info?.text ?? '';
	}

	/**
	 * Whether the subtitle stands right under the title as one centred block with it.
	 *
	 * @param {NoteKbSheet} sheet
	 * @return {boolean}
	 */
	function hasHeadSubtitle(sheet)
	{
		return Boolean(sheet.title) && !sheet.titleGlyph && Boolean(sheet.subtitle) && getMenuInfo(sheet) === '';
	}

	/**
	 * The native title of the sheet has no room for a glyph and stands apart from the subtitle:
	 * such a title is drawn by the head of the sheet.
	 *
	 * @param {NoteKbSheet} sheet
	 * @return {boolean}
	 */
	function hasHeadTitle(sheet)
	{
		return (Boolean(sheet.titleGlyph) && Boolean(sheet.title)) || hasHeadSubtitle(sheet);
	}

	function toAction(section, item, { onSelect, onClosed })
	{
		const action = {
			id: item.id,
			sectionCode: section.id,
			title: item.title,
			isDestructive: item.destructive === true,
			selected: item.selected === true,
			disabled: item.disabled === true,
			showArrow: item.arrow === true,
			onClickCallback: () => {
				onSelect(item.id);

				return Promise.resolve({ closeMenu: true, closeCallback: onClosed });
			},
		};

		if (item.subtitle)
		{
			action.subtitle = item.subtitle;
		}

		const icon = resolveNoteIcon(item.icon);
		if (icon)
		{
			action.icon = icon;
		}

		return action;
	}

	/**
	 * Props of `ContextMenu` for a sheet of kind `menu`, already parsed by `parseSheet`.
	 *
	 * @param {NoteKbSheet} sheet
	 * @param {{ onSelect: function(string): void, onClosed?: function(): void }} options `onClosed` is called
	 *     once the menu closed by an item is gone from the screen
	 * @return {Object}
	 */
	function toContextMenuProps(sheet, { onSelect, onClosed })
	{
		const sections = Array.isArray(sheet.sections) ? sheet.sections : [];
		const titlesBySectionCode = {};
		const actions = [];

		for (const section of sections)
		{
			if (section.title)
			{
				titlesBySectionCode[section.id] = section.title;
			}

			for (const item of section.items)
			{
				actions.push(toAction(section, item, { onSelect, onClosed }));
			}
		}

		return {
			testId: SHEET_TEST_ID,
			actions,
			titlesBySectionCode,
			params: {
				title: hasHeadTitle(sheet) ? '' : (sheet.title ?? ''),
				mediumPositionPercent: MEDIUM_POSITION_PERCENT,
			},
		};
	}

	module.exports = {
		toContextMenuProps,
		hasHeadTitle,
		hasHeadSubtitle,
		getMenuInfo,
	};
});
