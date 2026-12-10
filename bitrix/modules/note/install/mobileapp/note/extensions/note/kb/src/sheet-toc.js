/**
 * @module note/kb/src/sheet-toc
 */
jn.define('note/kb/src/sheet-toc', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Color, Indent } = require('tokens');
	const { H4 } = require('ui-system/typography/heading');
	const { Text4, Text5 } = require('ui-system/typography/text');

	// Literals, as at the confirm sheet: accio of later blocks looks for them as they are.
	const TestId = Object.freeze({
		SHEET: 'NOTE_KB_SHEET_TOC',
		ITEM_PREFIX: 'NOTE_KB_SHEET_TOC_ITEM_',
	});

	const ROW_HEIGHT = 48;
	// Room for the head and the paddings within the sheet, which is not taller than 82% of the screen.
	const SHEET_HEIGHT_SHARE = 0.82;
	const HEAD_RESERVE = 120;

	// Line boxes of the texts as the Android app draws them, as the fixed heights of `layout/ui/context-menu`.
	const TITLE_LINE_HEIGHT = 23;
	const SUBTITLE_LINE_HEIGHT = 19;

	function getListHeight(count)
	{
		const screenHeight = device?.screen?.height || 0;
		if (!(screenHeight > 0))
		{
			return count * ROW_HEIGHT;
		}

		const maxHeight = Math.max(ROW_HEIGHT, screenHeight * SHEET_HEIGHT_SHARE - HEAD_RESERVE);

		return Math.min(count * ROW_HEIGHT, maxHeight);
	}

	/**
	 * Body of a sheet of kind `toc`. It only reports the chosen heading: the sheet is closed by its owner.
	 */
	class NoteKbTocSheet extends LayoutComponent
	{
		/**
		 * Height of the body as `render` lays it out: the head and a row for each heading. A long list makes
		 * the body higher than the highest sheet, which opens at its percent then.
		 *
		 * @param {{title?: string, subtitle?: string, items: Array<NoteKbSheetTocItem>}} props
		 * @return {number}
		 */
		static getHeight({ title, subtitle, items })
		{
			let height = Indent.XL.toNumber() + items.length * ROW_HEIGHT + Indent.L.toNumber();
			if (title || subtitle)
			{
				height += Indent.M.toNumber();
				height += title ? TITLE_LINE_HEIGHT : 0;
				height += subtitle ? Indent.XS.toNumber() + SUBTITLE_LINE_HEIGHT : 0;
			}

			return height;
		}

		/**
		 * @param {{
		 *     title?: string,
		 *     subtitle?: string,
		 *     items: Array<NoteKbSheetTocItem>,
		 *     onSelect: function(string): void,
		 * }} props
		 */
		constructor(props)
		{
			super(props);

			this.scrollRef = null;
			this.scrolledToCurrent = false;
		}

		render()
		{
			const { title, subtitle, items } = this.props;

			return View(
				{
					testId: TestId.SHEET,
					safeArea: { bottom: true },
					style: {
						paddingTop: Indent.XL.toNumber(),
						paddingBottom: Indent.L.toNumber(),
					},
				},
				title || subtitle ? this.#renderHead(title, subtitle) : null,
				ScrollView(
					{
						ref: (ref) => {
							this.scrollRef = ref;
						},
						style: {
							marginTop: title || subtitle ? Indent.M.toNumber() : 0,
							height: getListHeight(items.length),
						},
					},
					View(
						{
							onLayout: ({ height }) => this.#scrollToCurrent(height),
						},
						...items.map((item) => this.#renderItem(item)),
					),
				),
			);
		}

		// The indent is on a view, as at the rows: the iOS app draws a text from the left edge of its frame,
		// paddings of the text itself aside.
		#renderHead(title, subtitle)
		{
			return View(
				{
					style: {
						paddingHorizontal: Indent.XL.toNumber(),
					},
				},
				title ? H4({
					text: title,
					color: Color.base1,
					numberOfLines: 1,
					ellipsize: 'end',
				}) : null,
				subtitle ? Text5({
					text: subtitle,
					color: Color.base3,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						marginTop: Indent.XS.toNumber(),
					},
				}) : null,
			);
		}

		#renderItem(item)
		{
			const { onSelect } = this.props;
			const current = Boolean(item.current);

			return View(
				{
					testId: `${TestId.ITEM_PREFIX}${item.id}`,
					accessibilityRole: 'button',
					accessibilityLabel: current
						? Loc.getMessage('NOTE_KB_SHEET_TOC_CURRENT_ARIA', { '#TITLE#': item.title })
						: item.title,
					style: {
						height: ROW_HEIGHT,
						justifyContent: 'center',
						paddingLeft: Indent.XL.toNumber() + (item.level - 1) * Indent.L.toNumber(),
						paddingRight: Indent.XL.toNumber(),
						...(current ? { backgroundColor: Color.accentSoftBlue3.toHex() } : {}),
					},
					onClick: () => onSelect(item.id),
				},
				Text4({
					text: item.title,
					color: current ? Color.accentMainPrimary : Color.base1,
					accent: current,
					numberOfLines: 1,
					ellipsize: 'end',
				}),
			);
		}

		// Once, on the first layout of the rows: later the reader scrolls himself.
		#scrollToCurrent(contentHeight)
		{
			if (this.scrolledToCurrent || !this.scrollRef || !(contentHeight > 0))
			{
				return;
			}

			this.scrolledToCurrent = true;
			const index = this.props.items.findIndex((item) => item.current);
			if (index < 0)
			{
				return;
			}

			const visibleHeight = getListHeight(this.props.items.length);
			const y = Math.min(
				contentHeight - visibleHeight,
				Math.max(0, index * ROW_HEIGHT - (visibleHeight - ROW_HEIGHT) / 2),
			);
			if (y > 0)
			{
				this.scrollRef.scrollTo({ y, animated: false });
			}
		}
	}

	module.exports = {
		NoteKbTocSheet,
	};
});
