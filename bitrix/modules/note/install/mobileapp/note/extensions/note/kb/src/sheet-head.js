/**
 * @module note/kb/src/sheet-head
 */
jn.define('note/kb/src/sheet-head', (require, exports, module) => {
	const { Color, Corner, Indent } = require('tokens');
	const { ScrollView } = require('layout/ui/scroll-view');
	const { H4 } = require('ui-system/typography/heading');
	const { Text4, Text5, Text6 } = require('ui-system/typography/text');
	const { IconView } = require('ui-system/blocks/icon');
	const { resolveNoteIcon } = require('note/kb/src/icons');
	const { hasHeadTitle, hasHeadSubtitle, getMenuInfo } = require('note/kb/src/sheet-menu');

	// Fixed heights: `ContextMenu` sizes the sheet by the declared height, not by the drawn one.
	const TITLE_HEIGHT = 52;
	const PATH_HEIGHT = 36;
	const TILES_HEIGHT = 74;
	const TILE_MIN_WIDTH = 80;
	const TILE_MAX_WIDTH = 120;
	const TILE_ICON_SIZE = 28;
	// The box of the icon of an item of `ContextMenu`, so that the glyph of the title stands over the icons.
	const GLYPH_BOX_SIZE = 30;
	const GLYPH_ICON_SIZE = 24;
	const GLYPH_EMOJI_SIZE = 20;
	// The block wraps its text, and the menu still wants the height up front: it is counted by the lines
	// of `Text5` (13/16) with the mean width of a letter of it.
	const INFO_LINE_HEIGHT = 16;
	const INFO_CHAR_WIDTH = 7;
	const INFO_FALLBACK_WIDTH = 360;
	// The title and the question under it wrap as well: `H4` (17/20) and `Text4` (15/18).
	const HEAD_TITLE_LINE_HEIGHT = 20;
	const HEAD_TITLE_CHAR_WIDTH = 9;
	const HEAD_SUBTITLE_LINE_HEIGHT = 18;
	const HEAD_SUBTITLE_CHAR_WIDTH = 8;

	/**
	 * The app breaks a word that does not fit the tile in the middle of it, so a label of one word is
	 * cut with an ellipsis on its line instead; only a label of several words wraps.
	 *
	 * @param {string} title
	 * @return {number}
	 */
	function getLabelLines(title)
	{
		return /\s/.test(String(title).trim()) ? 2 : 1;
	}

	function getScreenWidth()
	{
		return typeof device === 'undefined' ? 0 : Number(device.screen?.width) || 0;
	}

	/**
	 * A few tiles share the width of the sheet, so that a label of two words stays on one line on a narrow phone;
	 * many of them keep the least width and scroll.
	 *
	 * @param {number} count
	 * @return {number}
	 */
	function getTileWidth(count)
	{
		const shared = Math.floor((getScreenWidth() - 2 * Indent.L.toNumber()) / Math.max(count, 1));

		return Math.min(TILE_MAX_WIDTH, Math.max(TILE_MIN_WIDTH, shared));
	}

	/**
	 * The title with its glyph, the path of the row and its tiles above the items of the native menu,
	 * by the pattern of `RecentGridView`.
	 */
	class NoteKbSheetHead extends LayoutComponent
	{
		render()
		{
			const { title, titleGlyph, subtitle, centred, info, tiles } = this.props;
			let head = null;
			if (centred)
			{
				head = this.#renderCentredHead(title, subtitle);
			}
			else if (titleGlyph)
			{
				head = this.#renderTitle(title, titleGlyph);
			}

			return View(
				{},
				head,
				info ? this.#renderInfo(info) : (subtitle && !centred ? this.#renderPath(subtitle) : null),
				tiles.length > 0 ? this.#renderTiles(tiles) : null,
			);
		}

		// The title and the question about it read as one block: centred, the question right under the title,
		// both across the sheet with the side spaces of the menu items.
		#renderCentredHead(title, subtitle)
		{
			const { getTestId } = this.props;

			return View(
				{
					style: {
						paddingHorizontal: getHeadSideSpace(),
						paddingVertical: Indent.L.toNumber(),
					},
				},
				H4({
					testId: getTestId('sheet-title'),
					style: { textAlign: 'center' },
					text: title,
					color: Color.base1,
				}),
				Text4({
					testId: getTestId('sheet-subtitle'),
					style: {
						marginTop: Indent.XS.toNumber(),
						textAlign: 'center',
					},
					text: subtitle,
					color: Color.base2,
				}),
			);
		}

		#renderTitle(title, titleGlyph)
		{
			const { getTestId } = this.props;

			return View(
				{
					style: {
						height: TITLE_HEIGHT,
						flexDirection: 'row',
						alignItems: 'center',
						paddingLeft: Indent.M.toNumber() + Indent.L.toNumber(),
						paddingRight: Indent.XL.toNumber(),
					},
				},
				View(
					{
						testId: getTestId('sheet-title-glyph'),
						style: {
							width: GLYPH_BOX_SIZE,
							height: GLYPH_BOX_SIZE,
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					this.#renderGlyph(titleGlyph),
				),
				H4({
					testId: getTestId('sheet-title'),
					style: {
						flex: 1,
						marginLeft: Indent.L.toNumber(),
					},
					text: title,
					color: Color.base1,
					numberOfLines: 1,
					ellipsize: 'end',
				}),
			);
		}

		#renderGlyph(titleGlyph)
		{
			if (titleGlyph.emoji)
			{
				return Text({ text: titleGlyph.emoji, style: { fontSize: GLYPH_EMOJI_SIZE } });
			}

			const icon = resolveNoteIcon(titleGlyph.icon) ?? resolveNoteIcon('document');

			return IconView({ icon, size: GLYPH_ICON_SIZE, color: Color.base1 });
		}

		#renderPath(subtitle)
		{
			const { getTestId } = this.props;

			return View(
				{
					style: {
						height: PATH_HEIGHT,
						justifyContent: 'center',
						paddingHorizontal: Indent.XL.toNumber(),
					},
				},
				Text4({
					testId: getTestId('sheet-path'),
					text: subtitle,
					color: Color.base3,
					numberOfLines: 1,
					ellipsize: 'end',
				}),
			);
		}

		#renderInfo(info)
		{
			const { getTestId } = this.props;

			// The edges of the block and of its text stand where the menu items have their highlight and content.
			return View(
				{
					style: {
						paddingHorizontal: Indent.M.toNumber(),
						paddingVertical: Indent.XS.toNumber(),
					},
				},
				View(
					{
						testId: getTestId('sheet-info'),
						style: {
							paddingHorizontal: Indent.L.toNumber(),
							paddingVertical: Indent.M.toNumber(),
							borderRadius: Corner.L.toNumber(),
							backgroundColor: Color.bgContentSecondary.toHex(),
						},
					},
					Text5({
						testId: getTestId('sheet-info-text'),
						text: info,
						color: Color.base2,
					}),
				),
			);
		}

		#renderTiles(tiles)
		{
			const width = getTileWidth(tiles.length);

			return ScrollView(
				{
					horizontal: true,
					showsHorizontalScrollIndicator: false,
					style: {
						height: TILES_HEIGHT,
					},
				},
				View(
					{
						style: {
							flexDirection: 'row',
							// Tiles narrower than a wide screen stand in the middle of it, not at its left edge.
							justifyContent: 'center',
							minWidth: getScreenWidth() || undefined,
							paddingHorizontal: Indent.L.toNumber(),
						},
					},
					...tiles.map((tile) => this.#renderTile(tile, width)),
				),
			);
		}

		#renderTile(tile, width)
		{
			const { onSelect, getTestId } = this.props;
			const icon = resolveNoteIcon(tile.icon);

			return View(
				{
					testId: getTestId(`sheet-tile-${tile.id}`),
					accessibilityRole: 'button',
					accessibilityLabel: tile.title,
					style: {
						width,
						height: TILES_HEIGHT,
						alignItems: 'center',
						// Icons stay on one line whatever the number of lines of the labels under them.
						justifyContent: 'flex-start',
						paddingTop: Indent.M.toNumber(),
						paddingHorizontal: Indent.XS.toNumber(),
					},
					onClick: () => onSelect(tile.id),
				},
				// A tile without an icon keeps its place, so that its label stays on the line of the others.
				icon
					? IconView({ icon, size: TILE_ICON_SIZE, color: Color.base1 })
					: View({ style: { width: TILE_ICON_SIZE, height: TILE_ICON_SIZE } }),
				Text6({
					style: {
						marginTop: Indent.XS.toNumber(),
						textAlign: 'center',
					},
					text: tile.title,
					color: Color.base1,
					numberOfLines: getLabelLines(tile.title),
					ellipsize: 'end',
				}),
			);
		}
	}

	/**
	 * @param {string} info
	 * @return {number}
	 */
	function getInfoHeight(info)
	{
		const sideSpace = 2 * (Indent.M.toNumber() + Indent.L.toNumber());
		const width = Math.max((getScreenWidth() || INFO_FALLBACK_WIDTH) - sideSpace, INFO_CHAR_WIDTH);
		const lines = Math.max(1, Math.ceil((info.length * INFO_CHAR_WIDTH) / width));
		const frame = 2 * (Indent.XS.toNumber() + Indent.M.toNumber());

		return frame + lines * INFO_LINE_HEIGHT;
	}

	function getHeadSideSpace()
	{
		return Indent.M.toNumber() + Indent.L.toNumber();
	}

	function countLines(text, charWidth)
	{
		const width = Math.max((getScreenWidth() || INFO_FALLBACK_WIDTH) - 2 * getHeadSideSpace(), charWidth);

		return Math.max(1, Math.ceil((String(text).length * charWidth) / width));
	}

	/**
	 * @param {string} title
	 * @param {string} subtitle
	 * @return {number}
	 */
	function getCentredHeadHeight(title, subtitle)
	{
		return 2 * Indent.L.toNumber()
			+ countLines(title, HEAD_TITLE_CHAR_WIDTH) * HEAD_TITLE_LINE_HEIGHT
			+ Indent.XS.toNumber()
			+ countLines(subtitle, HEAD_SUBTITLE_CHAR_WIDTH) * HEAD_SUBTITLE_LINE_HEIGHT;
	}

	/**
	 * `customSection` of `ContextMenu` for a sheet of kind `menu`. The tap on a tile only reports
	 * its id: closing the menu is up to `onSelect`, the owner of the menu.
	 *
	 * @param {NoteKbSheet} sheet
	 * @param {{ onSelect: function(string): void, getTestId: function(string): string }} options
	 * @return {?{ layout: LayoutComponent, height: number }}
	 */
	function buildSheetHead(sheet, { onSelect, getTestId })
	{
		const title = sheet.title ?? '';
		const centred = hasHeadSubtitle(sheet);
		const titleGlyph = !centred && hasHeadTitle(sheet) ? sheet.titleGlyph : null;
		const info = getMenuInfo(sheet);
		// The information block takes the place of the subtitle.
		const subtitle = info === '' ? (sheet.subtitle ?? '') : '';
		const tiles = Array.isArray(sheet.tiles) ? sheet.tiles : [];
		if (titleGlyph === null && subtitle === '' && info === '' && tiles.length === 0)
		{
			return null;
		}

		let headHeight = titleGlyph === null ? 0 : TITLE_HEIGHT;
		if (centred)
		{
			headHeight = getCentredHeadHeight(title, subtitle);
		}

		return {
			layout: new NoteKbSheetHead({ title, titleGlyph, subtitle, centred, info, tiles, onSelect, getTestId }),
			height: headHeight
				+ (info === '' ? 0 : getInfoHeight(info))
				+ (subtitle === '' || centred ? 0 : PATH_HEIGHT)
				+ (tiles.length === 0 ? 0 : TILES_HEIGHT),
		};
	}


	module.exports = {
		buildSheetHead,
	};
});
