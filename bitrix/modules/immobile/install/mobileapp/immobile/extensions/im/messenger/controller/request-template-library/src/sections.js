/**
 * @module im/messenger/controller/request-template-library/src/sections
 */
jn.define('im/messenger/controller/request-template-library/src/sections', (require, exports, module) => {
	const { Color, Indent } = require('tokens');
	const { Icon } = require('ui-system/blocks/icon');
	const { Card, CardDesign, CardCorner } = require('ui-system/layout/card');
	const { Text5 } = require('ui-system/typography/text');
	const { ScrollView } = require('layout/ui/scroll-view');
	const { StatusBlock } = require('ui-system/blocks/status-block');

	const { Type } = require('type');

	const { Loc } = require('im/messenger/loc');
	const {
		CLUSTER_SECTION_PREFIX,
		LaunchSection,
		ScenarioSection,
	} = require('im/messenger/controller/request-template-library/src/const');
	const { ScenarioRow } = require('im/messenger/controller/request-template-library/src/list');
	const {
		SCREEN_PADDING,
		SearchField,
		SectionCell,
		SectionTitle,
		SectionTile,
	} = require('im/messenger/controller/request-template-library/src/common');

	const GAP = Indent.M.toNumber();

	/** Space below, so the last row goes above the floating "+". */
	const BOTTOM_SPACE = 84;

	/** How long the typing stays quiet before the query goes to the catalog. */
	const SEARCH_DELAY_MS = 300;

	/**
	 * Sections of the screen and the order they stand in. "Recent" is not among them: it lives in the
	 * quick pick under the button. The order is the one of the client — the catalog does not set it.
	 */
	const SECTION_ORDER = [
		{
			id: ScenarioSection.frequent,
			phrase: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SECTION_FREQUENT',
			icon: Icon.CLOCK,
		},
		{
			id: ScenarioSection.favorite,
			phrase: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SECTION_FAVORITE',
			icon: Icon.BOOKMARK,
		},
		{
			id: ScenarioSection.personal,
			phrase: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SECTION_PERSONAL',
			icon: Icon.PERSON,
		},
		{
			id: ScenarioSection.recommended,
			phrase: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SECTION_RECOMMENDED',
			icon: Icon.LIKE,
		},
	];

	/**
	 * @param {?CatalogResponse} catalog
	 * @return {Array<{id: string, title: string, icon: Icon, count: number}>}
	 */
	const getBehaviourSections = (catalog) => {
		return SECTION_ORDER.map((section) => ({
			id: section.id,
			title: Loc.getMessage(section.phrase),
			icon: section.icon,
			count: (catalog?.sections?.[section.id] ?? []).length,
		}));
	};

	/**
	 * @desc Clusters go in the order of the answer of the catalog: the client neither sorts them nor
	 *       drops the empty ones — an empty cluster does not leave the catalog at all.
	 * @param {?CatalogResponse} catalog
	 * @return {Array<{id: string, title: string, icon: Icon, count: number}>}
	 */
	const getClusterSections = (catalog) => {
		return (catalog?.clusters ?? []).map((cluster) => ({
			id: `${CLUSTER_SECTION_PREFIX}${cluster.code}`,
			title: cluster.title,
			icon: Icon.TAG,
			count: cluster.items.length,
		}));
	};

	/**
	 * @desc The section of a launch out of the identifier of a screen: a key of the catalog travels as
	 *       it is, any cluster as a single value, and anything else gives nothing at all — the receiver
	 *       has no default for the section. "Recent" is not a section of the sheet either: it lives in
	 *       the quick pick, and that launch names itself.
	 * @param {?string} sectionId
	 * @return {?string}
	 */
	const toLaunchSection = (sectionId) => {
		if (!Type.isString(sectionId))
		{
			return null;
		}

		if (sectionId.startsWith(CLUSTER_SECTION_PREFIX))
		{
			return LaunchSection.cluster;
		}

		return Object.values(ScenarioSection).includes(sectionId) ? sectionId : null;
	};

	/**
	 * @param {?CatalogResponse} catalog
	 * @param {string} sectionId
	 * @return {string}
	 */
	const getSectionTitle = (catalog, sectionId) => {
		const section = [...getBehaviourSections(catalog), ...getClusterSections(catalog)]
			.find((item) => item.id === sectionId);

		return section?.title ?? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ALL_TITLE');
	};

	/**
	 * @desc Sections and clusters point at the records of the same answer by identifier, so the rows
	 *       of a section are taken from the map of records and never fetched apart.
	 * @param {?CatalogResponse} catalog
	 * @param {string} sectionId
	 * @return {ScenarioRecord[]}
	 */
	const getSectionRecords = (catalog, sectionId) => {
		if (!catalog)
		{
			return [];
		}

		const ids = sectionId.startsWith(CLUSTER_SECTION_PREFIX)
			? (catalog.clusters ?? []).find((cluster) => `${CLUSTER_SECTION_PREFIX}${cluster.code}` === sectionId)?.items
			: catalog.sections?.[sectionId];

		return (ids ?? []).map((id) => catalog.items[id]).filter(Boolean);
	};

	/**
	 * @desc "All scenarios", step 1: the search under the header, the sections as tiles 2×2, the
	 *       clusters as a card with rows. The floating "+" is drawn by the sheet — it lives on a layer
	 *       and not in the content.
	 * @class ScenarioSections
	 */
	class ScenarioSections extends LayoutComponent
	{
		/**
		 * @desc The search string lives here and not in the state of the sheet. Up there it cost dearly:
		 *       every letter redrew the whole layer of the sheet, the field got its value back with a
		 *       delay and lost characters on fast typing. The sheet redraws a screen instead of creating
		 *       it anew, so what was typed survives favorites and removal.
		 */
		constructor(props)
		{
			super(props);

			this.isUnmounted = false;
			this.searchTimer = null;

			this.state = { searchString: '', found: null };
		}

		componentWillUnmount()
		{
			// the answer of the catalog may come when the screen has already left: a query in flight is
			// not a reason to draw on a screen that is gone
			this.isUnmounted = true;
			clearTimeout(this.searchTimer);
		}

		/**
		 * @return {string}
		 */
		get searchString()
		{
			return this.state.searchString;
		}

		render()
		{
			const { searchString } = this;

			return View(
				{ testId: 'scenario-sections', style: { flex: 1 } },
				SearchField({
					value: searchString,
					placeholder: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SEARCH_PLACEHOLDER'),
					onChange: this.#onSearchChange,
					onClear: this.#onSearchClear,
				}),
				searchString.trim() === '' ? this.#renderSections() : this.#renderSearchResults(),
			);
		}

		/**
		 * @desc Search is a separate action of the catalog, not a filter over the answer already taken.
		 *       The answer of a query the person has already retyped is dropped.
		 *
		 *       The catalog is asked when the typing stops and not on every letter: a word of eight
		 *       letters is one query and not eight, and without the network it is one refusal and not
		 *       eight toasts in a row.
		 */
		#onSearchChange = (searchString) => {
			this.setState({ searchString });

			clearTimeout(this.searchTimer);
			this.searchTimer = setTimeout(() => this.#askCatalog(searchString), SEARCH_DELAY_MS);
		};

		/**
		 * @param {string} searchString
		 */
		#askCatalog = async (searchString) => {
			const found = await this.props.onSearch?.(searchString);
			if (found !== undefined && !this.isUnmounted && this.state.searchString === searchString)
			{
				this.setState({ found: found ?? null });
			}
		};

		#onSearchClear = () => {
			this.#onSearchChange('');
		};

		#renderSections()
		{
			const { catalog, onOpenSection } = this.props;
			const behaviour = getBehaviourSections(catalog);
			const clusters = getClusterSections(catalog);

			const rows = [];
			for (let i = 0; i < behaviour.length; i += 2)
			{
				rows.push(behaviour.slice(i, i + 2));
			}

			return ScrollView(
				{ style: { flex: 1 } },
				SectionTitle({
					text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_GROUP_SECTIONS'),
					paddingTop: Indent.S.toNumber(),
				}),
				...rows.map((row, rowIndex) => View(
					{
						style: {
							flexDirection: 'row',
							flexShrink: 0,
							paddingHorizontal: SCREEN_PADDING,
							marginBottom: rowIndex === rows.length - 1 ? 0 : GAP,
						},
					},
					...row.map((section, index) => View(
						{ style: { flex: 1, marginLeft: index === 0 ? 0 : GAP } },
						SectionTile({ section, onClick: () => onOpenSection?.(section.id) }),
					)),
					row.length === 1 && View({ style: { flex: 1, marginLeft: GAP } }),
				)),
				clusters.length > 0 && SectionTitle({
					text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_GROUP_CLUSTERS'),
					paddingTop: Indent.XL4.toNumber(),
				}),
				clusters.length > 0 && View(
					{ style: { paddingHorizontal: SCREEN_PADDING, flexShrink: 0 } },
					Card(
						{
							testId: 'scenario-clusters-card',
							design: CardDesign.PRIMARY,
							corner: CardCorner.L,
							border: true,
							// the border is a token lighter than usual — the card does not argue with the tiles
							borderColor: Color.bgSeparatorSecondary.toHex(),
							selected: false,
							excludePaddingSide: { vertical: true },
						},
						...clusters.map((section, index) => SectionCell({
							section,
							divider: index < clusters.length - 1,
							onClick: () => onOpenSection?.(section.id),
						})),
					),
				),
				View({ style: { height: BOTTOM_SPACE, flexShrink: 0 } }),
			);
		}

		#renderSearchResults()
		{
			const { onRun, onToggleFavorite, onMore } = this.props;
			const { searchString, found } = this.state;
			const records = (found?.order ?? []).map((id) => found.items[id]).filter(Boolean);

			if (records.length === 0)
			{
				return View(
					{ style: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 } },
					StatusBlock({
						testId: 'scenario-search-empty',
						emptyScreen: true,
						title: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_SEARCH_TITLE'),
						titleColor: Color.base2,
						description: Loc.getMessage(
							'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_SEARCH_DESCRIPTION',
							{ '#color#': Color.accentMainLinks.toHex() },
						),
						descriptionColor: Color.base3,
						onDescriptionLinkClick: this.#onSearchClear,
					}),
				);
			}

			return ScrollView(
				{ style: { flex: 1 } },
				View(
					{
						style: {
							paddingHorizontal: SCREEN_PADDING,
							paddingTop: Indent.S.toNumber(),
							paddingBottom: Indent.M.toNumber(),
						},
					},
					Text5({
						text: Loc.getMessage(
							'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SEARCH_FOUND',
							{ '#COUNT#': records.length },
						),
						color: Color.base3,
					}),
				),
				...records.map((record, index) => ScenarioRow({
					record,
					index,
					searchString,
					testIdPrefix: 'scenario-search',
					divider: index < records.length - 1,
					onRun: () => onRun?.(record),
					onToggleFavorite,
					onMore,
				})),
				View({ style: { height: BOTTOM_SPACE, flexShrink: 0 } }),
			);
		}
	}

	module.exports = {
		ScenarioSections,
		getBehaviourSections,
		getClusterSections,
		getSectionTitle,
		getSectionRecords,
		toLaunchSection,
	};
});
