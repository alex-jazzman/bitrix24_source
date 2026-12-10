/**
 * @module im/messenger/controller/request-template-library/src/list
 */
jn.define('im/messenger/controller/request-template-library/src/list', (require, exports, module) => {
	const { Color, Indent } = require('tokens');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { BBCodeText } = require('ui-system/typography/bbcodetext');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { ScrollView } = require('layout/ui/scroll-view');

	const { Loc } = require('im/messenger/loc');
	const { ScenarioSection } = require('im/messenger/controller/request-template-library/src/const');
	const {
		SCREEN_PADDING,
		NewBadge,
		RunButton,
	} = require('im/messenger/controller/request-template-library/src/common');

	/** Space below: the last row must not run into the edge of the sheet. */
	const BOTTOM_SPACE = 84;

	/**
	 * @desc Row of a record: on the left the tap zone of the launch with the title up to two lines, on
	 *       the right the send button, the bookmark "in favorites" and "···". The bookmark is both an
	 *       indicator and a button to remove: records are added to favorites through the menu.
	 *
	 *       The send button does exactly what a tap on the title does — it is an affordance and not a
	 *       second action.
	 *
	 *       The row keeps the mark of favorites in its own state: a switch has to change this row and
	 *       not to redraw the whole list.
	 * @class ScenarioRowClass
	 */
	class ScenarioRowClass extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.isUnmounted = false;

			this.state = { isFavorite: props.record.isFavorite === true };
		}

		render()
		{
			const {
				record,
				index,
				testIdPrefix = 'scenario-item',
				searchString = '',
				divider = true,
				onRun,
				onMore,
			} = this.props;

			return View(
				{
					testId: `${testIdPrefix}-row-${index}`,
					style: {
						flexDirection: 'row',
						// rows of a scrolling column are not shrunk: otherwise the text is cut
						flexShrink: 0,
						paddingLeft: SCREEN_PADDING,
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				View(
					{ style: { flex: 1 } },
					View(
						{
							style: {
								flexDirection: 'row',
								alignItems: 'center',
								paddingVertical: Indent.XL.toNumber(),
								paddingRight: Indent.XL.toNumber(),
							},
						},
						View(
							{
								testId: `${testIdPrefix}-run-${index}`,
								style: { flex: 1, flexDirection: 'row', alignItems: 'center' },
								onClick: onRun,
							},
							BBCodeText({
								testId: `${testIdPrefix}-title-${index}`,
								size: 3,
								value: ScenarioRowClass.#highlight(record.title, searchString),
								showBBCode: true,
								color: Color.base1,
								numberOfLines: 2,
								ellipsize: 'end',
								style: { flexShrink: 1 },
							}),
							record.isNew && NewBadge({ style: { marginLeft: Indent.S.toNumber() } }),
						),
						RunButton({
							testId: `${testIdPrefix}-send-${index}`,
							onClick: onRun,
						}),
						this.state.isFavorite && View(
							{
								testId: `${testIdPrefix}-favorite-${index}`,
								style: {
									width: 32,
									height: 32,
									alignItems: 'center',
									justifyContent: 'center',
								},
								onClick: this.toggleFavorite,
							},
							IconView({
								icon: Icon.SOLID_BOOKMARK,
								size: 24,
								color: Color.accentMainPrimaryalt,
							}),
						),
						View(
							{
								testId: `${testIdPrefix}-menu-${index}`,
								style: {
									width: 32,
									height: 32,
									alignItems: 'center',
									justifyContent: 'center',
								},
								onClick: () => onMore?.({
									record,
									ref: this.menuRef,
									isFavorite: this.state.isFavorite,
									toggleFavorite: this.toggleFavorite,
								}),
							},
							IconView({
								forwardRef: this.#bindMenuRef,
								icon: Icon.MORE,
								size: 24,
								color: Color.base4,
							}),
						),
					),
					divider && View({
						style: {
							height: 0.5,
							backgroundColor: Color.bgSeparatorSecondary.toHex(),
						},
					}),
				),
			);
		}

		/**
		 * @desc The answer of the catalog carries the mark it settled on, so the row shows what the
		 *       catalog says and not what it guessed itself.
		 */
		toggleFavorite = async () => {
			const answer = await this.props.onToggleFavorite?.(this.props.record);
			// the answer may come when the row has already left the screen — the sheet closed or the
			// section changed; there is nothing to redraw then
			if (!answer || this.isUnmounted)
			{
				return;
			}

			this.setState({ isFavorite: answer.isFavorite });
		};

		componentWillUnmount()
		{
			this.isUnmounted = true;
		}

		#bindMenuRef = (ref) => {
			this.menuRef = ref;
		};

		/**
		 * @desc The title of a personal record is typed by a person, and the row draws it as BBCode to
		 *       paint the found part. Without escaping, a title with [B] or [URL=…] inside would be read
		 *       as markup instead of text.
		 * @param {string} text
		 * @return {string}
		 */
		static #escapeBBCode(text)
		{
			return text.replaceAll('[', '&#91;').replaceAll(']', '&#93;');
		}

		/**
		 * @param {string} text
		 * @param {string} searchString
		 * @return {string}
		 */
		static #highlight(text, searchString)
		{
			const safeText = ScenarioRowClass.#escapeBBCode(text);
			const search = searchString.trim();
			if (search === '')
			{
				return safeText;
			}

			const safeSearch = ScenarioRowClass.#escapeBBCode(search);

			return safeText.replaceAll(
				new RegExp(safeSearch.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`), 'gi'),
				(match) => `[COLOR=${Color.accentMainCopilot.toHex()}]${match}[/COLOR]`,
			);
		}
	}

	const getEmptyTitle = (section) => {
		if (section === ScenarioSection.frequent)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_FREQUENT_TITLE');
		}

		if (section === ScenarioSection.favorite)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_FAVORITE_TITLE');
		}

		if (section === ScenarioSection.personal)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_PERSONAL_TITLE');
		}

		return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_COMMON_TITLE');
	};

	const getEmptyDescription = (section) => {
		if (section === ScenarioSection.frequent)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_FREQUENT_DESCRIPTION');
		}

		if (section === ScenarioSection.favorite)
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_FAVORITE_DESCRIPTION');
		}

		if (section === ScenarioSection.personal)
		{
			// the color of the link is a token and not a number inside the phrase: a number would not
			// follow the theme and would leave to the translators in every locale
			return Loc.getMessage(
				'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_PERSONAL_DESCRIPTION',
				{ '#color#': Color.accentMainLinks.toHex() },
			);
		}

		return Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_COMMON_DESCRIPTION');
	};

	/**
	 * @desc Every section has its own empty state. "Frequent" is not substituted by recommended
	 *       records: substituting "what you launched often" by an editorial set is a deception.
	 * @param {{section: string, onCreate?: Function}} props
	 */
	const EmptyState = ({ section, onCreate }) => View(
		{
			style: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
			onClick: () => Keyboard.dismiss(),
		},
		StatusBlock({
			testId: 'scenario-list-empty-state',
			emptyScreen: true,
			title: getEmptyTitle(section),
			titleColor: Color.base2,
			description: getEmptyDescription(section),
			descriptionColor: Color.base3,
			onDescriptionLinkClick: section === ScenarioSection.personal ? onCreate : null,
		}),
	);

	/**
	 * @desc List of a section — step 2 of "All scenarios". There is no search here: it stays on the
	 *       screen of sections, two identical fields in a row would duplicate each other.
	 *
	 *       Nothing of its own is kept here: the rows come ready and each row lives its own life.
	 * @param {{section: string, records?: ScenarioRecord[]}} props
	 * @param {Function} props.onRun
	 * @param {Function} props.onToggleFavorite
	 * @param {Function} props.onMore
	 * @param {Function} [props.onCreate]
	 */
	const ScenarioListView = ({ section, records = [], onRun, onToggleFavorite, onMore, onCreate }) => View(
		{ testId: 'scenario-list', style: { flex: 1 } },
		records.length === 0
			? EmptyState({ section, onCreate })
			: ScrollView(
				{ style: { flex: 1 } },
				...records.map((record, index) => ScenarioRow({
					record,
					index,
					divider: index < records.length - 1,
					onRun: () => onRun?.(record),
					onToggleFavorite,
					onMore,
				})),
				View({ style: { height: BOTTOM_SPACE, flexShrink: 0 } }),
			),
	);

	/**
	 * @param {object} props
	 * @return {ScenarioRowClass}
	 */
	const ScenarioRow = (props) => new ScenarioRowClass(props);

	module.exports = { ScenarioRow, ScenarioRowClass, ScenarioListView };
});
