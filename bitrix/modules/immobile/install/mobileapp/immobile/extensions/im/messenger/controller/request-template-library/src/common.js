/**
 * @module im/messenger/controller/request-template-library/src/common
 */
jn.define('im/messenger/controller/request-template-library/src/common', (require, exports, module) => {
	const { Color, Indent, Corner } = require('tokens');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { Text3, Text4, Text5, Text6 } = require('ui-system/typography/text');
	const { H4 } = require('ui-system/typography/heading');
	const { BadgeCounter, BadgeCounterDesign, BadgeCounterSize } = require('ui-system/blocks/badges/counter');
	const { TextField } = require('ui-system/typography/text-field');
	const { transparent } = require('utils/color');

	const { Loc } = require('im/messenger/loc');
	const { ScenarioType } = require('im/messenger/controller/request-template-library/src/const');
	const {
		SectionGradientIcon,
		getGradientIconSvg,
	} = require('im/messenger/controller/request-template-library/src/gradient-icons');

	/** Side padding of a screen — 18, as everywhere in mobile Bitrix24. */
	const SCREEN_PADDING = Indent.XL3.toNumber();

	/** Height of the header of the sheet: the title in the center, "back" on the left. */
	const HEADER_HEIGHT = 44;

	/** The same with a subtitle under the title — as in the header of the chat with the agent. */
	const HEADER_HEIGHT_WITH_SUBTITLE = 56;

	/** Tile of the quick pick. */
	const TILE_HEIGHT = 132;

	/** Tile of a section on "All scenarios". */
	const SECTION_TILE_HEIGHT = 84;

	/**
	 * The icon of a section is bigger than the icon of a cluster row: in the row it is a marker and
	 * not the main element.
	 */
	const SECTION_ICON_SIZE = 28;
	const CELL_ICON_SIZE = 20;

	/**
	 * Light branded gradient of BitrixGPT for the backgrounds of the tiles. The tokens are the same
	 * the design-system banner GptBanner uses — not a monotone violet.
	 */
	const GPT_SOFT_GRADIENT = {
		angle: 135,
		colors: [
			Color.bgBitrixGptLightGradient4.toHex(),
			Color.bgBitrixGptLightGradient3.toHex(),
			Color.bgBitrixGptLightGradient2.toHex(),
		],
	};

	/**
	 * @param {number} count
	 * @return {string}
	 */
	function scenarioCountLabel(count)
	{
		if (count === 0)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_COUNT_EMPTY');
		}

		return Loc.getMessagePlural(
			'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_COUNT',
			count,
			{ '#COUNT#': count },
		);
	}

	/**
	 * @desc Title of the collapsed sheet: centered, without "back".
	 * @param {{text: string, onCreate?: Function}} props
	 */
	const SheetTitle = ({ text, onCreate }) => View(
		{
			testId: 'scenario-sheet-title',
			style: {
				height: HEADER_HEIGHT,
				flexDirection: 'row',
				alignItems: 'center',
				paddingHorizontal: Indent.S.toNumber(),
			},
		},
		// side zones of equal width: the title stands in the center and does not shift because of "+"
		View({ style: { width: HEADER_HEIGHT } }),
		View(
			{ style: { flex: 1, alignItems: 'center', justifyContent: 'center' } },
			H4({ text, color: Color.base1 }),
		),
		View(
			{
				testId: 'scenario-create-button-inline',
				style: {
					width: HEADER_HEIGHT,
					height: HEADER_HEIGHT,
					alignItems: 'center',
					justifyContent: 'center',
				},
				onClick: onCreate,
			},
			onCreate && IconView({ icon: Icon.PLUS, size: 26, color: Color.accentMainPrimary }),
		),
	);

	/**
	 * @desc Header of the unfolded sheet: "back" on the left, the title in the center. The side zones
	 *       are of equal width, so the title stands where it stood in the collapsed picker.
	 * @param {{title: string, subtitle?: ?string, onBack: Function}} props
	 */
	const SheetHeader = ({ title, subtitle, onBack }) => View(
		{
			testId: 'scenario-sheet-header',
			style: {
				// with a subtitle the header is taller: the subtitle lives in the header and not as a
				// separate line above the list, where it read as a scrap of text
				height: subtitle ? HEADER_HEIGHT_WITH_SUBTITLE : HEADER_HEIGHT,
				flexDirection: 'row',
				alignItems: 'center',
				paddingHorizontal: Indent.S.toNumber(),
			},
		},
		View(
			{
				testId: 'scenario-sheet-back',
				style: {
					width: HEADER_HEIGHT,
					height: HEADER_HEIGHT,
					alignItems: 'center',
					justifyContent: 'center',
				},
				onClick: onBack,
			},
			IconView({ icon: Icon.ARROW_TO_THE_LEFT, size: 28, color: Color.base3 }),
		),
		View(
			{ style: { flex: 1, alignItems: 'center', justifyContent: 'center' } },
			H4({ text: title, color: Color.base1, numberOfLines: 1, ellipsize: 'end' }),
			subtitle && Text6({
				testId: 'scenario-sheet-subtitle',
				text: subtitle,
				color: Color.base4,
				numberOfLines: 1,
				ellipsize: 'end',
			}),
		),
		View({ style: { width: HEADER_HEIGHT } }),
	);

	/**
	 * @desc Label of the group in the picker: "Recent" / "Recommended".
	 * @param {{text: string}} props
	 */
	const GroupLabel = ({ text }) => View(
		{
			style: {
				height: 38,
				justifyContent: 'center',
				paddingHorizontal: SCREEN_PADDING,
			},
		},
		Text4({ text, color: Color.base4 }),
	);

	/**
	 * @desc Label of a group on the screen of sections: a step smaller and gray.
	 * @param {{text: string, paddingTop?: number, paddingBottom?: number}} props
	 */
	const SectionTitle = ({ text, paddingTop, paddingBottom }) => View(
		{
			style: {
				paddingHorizontal: SCREEN_PADDING,
				paddingTop: paddingTop ?? Indent.XL.toNumber(),
				paddingBottom: paddingBottom ?? Indent.M.toNumber(),
			},
		},
		Text5({ text, color: Color.base3 }),
	);

	/**
	 * @desc Launch badge of a tile: a ring with an arrow. Decorative — the whole tile is tappable.
	 *
	 *       The arrow and the ring are of one color of the BitrixGPT palette and not of a gradient: a
	 *       gradient border cannot be set in JaNative, and a gradient svg arrow inside the tiles was
	 *       drawn every other time. The icons of the sections do keep the gradient — there is one of
	 *       them per tile.
	 * @param {{testId?: string, onClick?: Function}} [props]
	 */
	const RunBadge = ({ testId, onClick } = {}) => View(
		{
			testId,
			style: {
				width: 26,
				height: 26,
				borderRadius: 13,
				borderWidth: 1,
				borderColor: Color.bgBitrixGptLineGradient3.toHex(),
				alignItems: 'center',
				justifyContent: 'center',
			},
			onClick,
		},
		IconView({ icon: Icon.ARROW_TO_THE_RIGHT, size: 18, color: Color.bgBitrixGptLineGradient3 }),
	);

	/**
	 * @desc Send button of a row of the list. The tap zone is wider than the ring itself: 26 points
	 *       are too few for a finger, and a bigger ring would argue with the title of the record.
	 * @param {{testId: string, onClick: Function}} props
	 */
	const RunButton = ({ testId, onClick }) => View(
		{
			testId,
			style: {
				width: 40,
				height: 40,
				alignItems: 'center',
				justifyContent: 'center',
			},
			onClick,
		},
		RunBadge(),
	);

	/**
	 * @desc The "New" mark of a record the catalog marked by hand.
	 * @param {{style?: object}} [props]
	 */
	const NewBadge = ({ style = {} } = {}) => BadgeCounter({
		design: BadgeCounterDesign.BITRIX_GPT_TINTED,
		size: BadgeCounterSize.M,
		value: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_BADGE_NEW'),
		// next to a title of two lines the badge otherwise shrinks and its text is cut
		style: { flexShrink: 0, ...style },
	});

	/**
	 * @desc Tile of a record in the quick pick: the title up to three lines, the origin and the launch
	 *       badge below. The background is the light gradient of BitrixGPT.
	 * @param {{record: ScenarioRecord, index: number, onClick: Function}} props
	 */
	const ScenarioTile = ({ record, index, onClick }) => View(
		{
			testId: `scenario-tile-${index}`,
			style: {
				// without flex: the width is given out by the wrapper of the row. With flex:1 inside a
				// column wrapper the height counts from flex-basis 0 and the tile collapses
				height: TILE_HEIGHT,
				flexShrink: 0,
				justifyContent: 'space-between',
				padding: Indent.XL2.toNumber(),
				borderRadius: Corner.L.toNumber(),
				backgroundColorGradient: GPT_SOFT_GRADIENT,
			},
			onClick,
		},
		Text4({
			text: record.title,
			color: Color.base1,
			accent: true,
			numberOfLines: 3,
			ellipsize: 'end',
		}),
		View(
			{
				style: {
					flexDirection: 'row',
					flexShrink: 0,
					alignItems: 'center',
					justifyContent: 'space-between',
				},
			},
			Text6({
				text: record.type === ScenarioType.personal
					? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SOURCE_PERSONAL')
					: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SOURCE_SYSTEM'),
				color: Color.base3,
				numberOfLines: 1,
				ellipsize: 'end',
				style: { flexShrink: 1 },
			}),
			RunBadge(),
		),
	);

	/**
	 * @desc The fourth tile of the picker — the way into "All scenarios" with a counter.
	 * @param {{count: number, onClick: Function}} props
	 */
	const AllScenariosTile = ({ count, onClick }) => View(
		{
			testId: 'scenario-tile-all',
			style: {
				height: TILE_HEIGHT,
				flexShrink: 0,
				justifyContent: 'space-between',
				padding: Indent.XL2.toNumber(),
				borderRadius: Corner.L.toNumber(),
				backgroundColor: Color.bgContentSecondary.toHex(),
			},
			onClick,
		},
		View(
			{
				style: {
					width: 36,
					height: 36,
					borderRadius: Corner.M.toNumber(),
					backgroundColor: Color.accentMainPrimary.toHex(),
					alignItems: 'center',
					justifyContent: 'center',
				},
			},
			IconView({ icon: Icon.AI_STARS, size: 22, color: Color.baseWhiteFixed }),
		),
		View(
			{
				style: {
					flexDirection: 'row',
					flexShrink: 0,
					alignItems: 'center',
					justifyContent: 'space-between',
				},
			},
			View(
				{ style: { flex: 1 } },
				Text4({
					text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ALL_TITLE'),
					color: Color.base1,
					accent: true,
					numberOfLines: 1,
					ellipsize: 'end',
				}),
				Text6({
					text: scenarioCountLabel(count),
					color: Color.base4,
					numberOfLines: 1,
					ellipsize: 'end',
				}),
			),
			IconView({ icon: Icon.CHEVRON_TO_THE_RIGHT, size: 20, color: Color.base4 }),
		),
	);

	/**
	 * @desc Tile of a section on "All scenarios": the icon on top, the title and the counter at the
	 *       bottom edge. The grid of 2×2 is the look of the mockup the customer approved.
	 * @param {{section: {id: string, title: string, count: number, icon: Icon}, onClick: Function}} props
	 */
	const SectionTile = ({ section, onClick }) => View(
		{
			testId: `scenario-section-${section.id}`,
			style: {
				height: SECTION_TILE_HEIGHT,
				flexShrink: 0,
				justifyContent: 'space-between',
				padding: Indent.XL2.toNumber(),
				borderRadius: Corner.L.toNumber(),
				backgroundColorGradient: GPT_SOFT_GRADIENT,
			},
			onClick,
		},
		SectionGradientIcon[section.id]
			? Image({
				svg: getGradientIconSvg(SectionGradientIcon[section.id]),
				style: { width: SECTION_ICON_SIZE, height: SECTION_ICON_SIZE },
			})
			: IconView({ icon: section.icon, size: SECTION_ICON_SIZE, color: Color.base2 }),
		// the title and the counter go as a pair at the bottom edge, the icon at the top one
		View(
			{},
			Text5({
				text: section.title,
				color: Color.base1,
				accent: true,
				numberOfLines: 2,
				ellipsize: 'end',
			}),
			Text6({
				text: scenarioCountLabel(section.count),
				color: section.count > 0 ? Color.base3 : Color.base4,
				numberOfLines: 1,
				ellipsize: 'end',
			}),
		),
	);

	/**
	 * @desc Row of a cluster in the card: the icon, the title, the number of records near the chevron.
	 * @param {{section: {id: string, title: string, count: number, icon: Icon}}} props
	 * @param {boolean} [props.divider]
	 * @param {Function} props.onClick
	 */
	const SectionCell = ({ section, divider = true, onClick }) => View(
		{
			testId: `scenario-section-${section.id}`,
			style: { flexShrink: 0 },
			onClick,
		},
		View(
			{
				style: {
					flexDirection: 'row',
					alignItems: 'center',
					paddingVertical: Indent.XL3.toNumber() - 2,
				},
			},
			IconView({ icon: section.icon, size: CELL_ICON_SIZE, color: Color.base4 }),
			Text3({
				text: section.title,
				color: Color.base1,
				numberOfLines: 1,
				ellipsize: 'end',
				style: { flex: 1, marginLeft: Indent.S.toNumber() },
			}),
			Text4({
				text: String(section.count),
				color: Color.base4,
				style: { marginRight: Indent.S.toNumber() },
			}),
			IconView({ icon: Icon.CHEVRON_TO_THE_RIGHT, size: 20, color: Color.base4 }),
		),
		divider && View({
			style: {
				height: 0.5,
				backgroundColor: Color.bgSeparatorSecondary.toHex(),
			},
		}),
	);

	/**
	 * @desc The search field. Its markup repeats the search bar of the lists of jn-list, so the look
	 *       does not diverge; the component itself is a bundle file of that extension and cannot be
	 *       required from here.
	 * @param {{value: string, placeholder: string, onChange: Function, onClear: Function}} props
	 */
	const SearchField = ({ value, placeholder, onChange, onClear }) => View(
		{
			testId: 'scenario-search',
			style: {
				width: '100%',
				paddingHorizontal: Indent.XL2.toNumber(),
				paddingVertical: Indent.XS.toNumber(),
			},
		},
		View(
			{
				style: {
					backgroundColor: transparent(Color.base5.toHex(), 0.25),
					height: 36,
					borderRadius: Corner.M.toNumber(),
					width: '100%',
					flexDirection: 'row',
					paddingVertical: Indent.M.toNumber(),
					paddingHorizontal: Indent.L.toNumber(),
					alignItems: 'center',
				},
			},
			IconView({
				size: 22,
				color: Color.base4,
				icon: Icon.SEARCH,
				style: { marginRight: Indent.S.toNumber() },
			}),
			TextField({
				testId: 'scenario-search-text-field',
				placeholder,
				placeholderTextColor: Color.base4.toHex(),
				size: 4,
				color: Color.base1,
				style: { flex: 1 },
				value,
				onChangeText: onChange,
				onSubmitEditing: () => Keyboard.dismiss(),
			}),
			value !== '' && IconView({
				testId: 'scenario-search-clear-button',
				size: 22,
				color: Color.base4,
				icon: Icon.CROSS,
				onClick: onClear,
			}),
		),
	);

	/**
	 * @desc An error as a line at the place of the action: confirmations went to a toast, while an
	 *       error explains why the action did not pass and stays next to it.
	 * @param {{text: string}} props
	 */
	const NoticeLine = ({ text }) => View(
		{
			testId: 'scenario-notice',
			style: {
				paddingHorizontal: SCREEN_PADDING,
				paddingTop: Indent.M.toNumber(),
			},
		},
		Text5({ text, color: Color.accentMainAlert, numberOfLines: 3 }),
	);

	module.exports = {
		SCREEN_PADDING,
		HEADER_HEIGHT,
		TILE_HEIGHT,
		SECTION_TILE_HEIGHT,
		GPT_SOFT_GRADIENT,
		scenarioCountLabel,
		SheetTitle,
		SheetHeader,
		GroupLabel,
		SectionTitle,
		RunBadge,
		RunButton,
		NewBadge,
		ScenarioTile,
		AllScenariosTile,
		SectionTile,
		SectionCell,
		SearchField,
		NoticeLine,
	};
});
