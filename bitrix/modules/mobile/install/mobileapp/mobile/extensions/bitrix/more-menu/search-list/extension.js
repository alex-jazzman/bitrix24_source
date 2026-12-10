/**
 * @module more-menu/search-list
 */
jn.define('more-menu/search-list', (require, exports, module) => {
	const { debounce } = require('utils/function');
	const { List } = require('more-menu/ui/list');
	const { PropTypes } = require('utils/validation');
	const { Color, Indent } = require('tokens');
	const { Text3 } = require('ui-system/typography/text');
	const { Loc } = require('loc');
	const {
		handleItemClick,
	} = require('more-menu/utils');

	const isIosPlatform = Application.getPlatform() === 'ios';

	/**
	 * @class SearchList
	 */
	class SearchList extends LayoutComponent
	{
		/**
		 * @param {object} props.layout
		 * @param {function} props.getMenuList
		 * @param {string} props.testId
		 * @param {function} [props.onItemClick]
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				filteredSections: null,
				searchText: '',
				searchActive: false,
			};

			this.debounceFilter = debounce(this.#handleSearch.bind(this), 500);
		}

		get layout()
		{
			return this.props.layout;
		}

		static setListeners({ layout, getMenuList, testId, onItemClick, rightButtons = [] })
		{
			// eslint-disable-next-line no-param-reassign
			layout.search.mode = 'layout';

			const buttons = [
				{
					type: 'search',
					id: 'search',
					callback: () => {
						const searchList = new SearchList({
							layout,
							getMenuList,
							testId,
							onItemClick,
						});

						layout.search.show(searchList);

						layout.search.on('textChanged', ({ text }) => {
							searchList.debounceFilter(text);
						});
					},
				},
				...rightButtons,
			];

			layout.setRightButtons(buttons);
		}

		/**
		 * @param {string} text
		 */
		#handleSearch(text)
		{
			const searchText = text.trim().toLowerCase();

			if (searchText === '')
			{
				this.setState({
					filteredSections: null,
					searchText: '',
					searchActive: false,
				});

				return;
			}

			const filteredSections = this.#performSearch(searchText);

			this.setState({
				filteredSections,
				searchText,
				searchActive: true,
			});
		}

		/**
		 * @param {string} searchText
		 * @returns {Array}
		 */
		#performSearch(searchText)
		{
			const currentMenuList = this.props.getMenuList();

			return currentMenuList
				.map((section) => {
					const filteredItems = section.items
						.filter((item) => !item.hidden && item.title.toLowerCase().includes(searchText))
						.map((item) => ({ ...item }));

					return filteredItems.length > 0
						? { ...section, items: filteredItems }
						: null;
				})
				.filter(Boolean);
		}

		render()
		{
			const {
				searchActive,
				filteredSections,
			} = this.state;
			const { testId } = this.props;

			const menuList = this.props.getMenuList();

			const dataToRender = searchActive ? filteredSections : menuList;
			if (Array.isArray(dataToRender) && dataToRender.length === 0)
			{
				return View(
					{
						style: {
							alignItems: 'center',
						},
					},
					Text3({
						color: Color.base3.toHex(),
						text: Loc.getMessage('MENU_SEARCH_EMPTY_SEARCH_TEXT'),
						style: {
							height: 60,
						},
					}),
				);
			}

			return ScrollView(
				{},
				View(
					{
						onPan: () => Keyboard.dismiss(),
						style: {
							marginHorizontal: Indent.XL3.toNumber(),
						},
					},
					new List({
						testId: searchActive ? `${testId}-search-filled` : testId,
						structure: dataToRender,
						onItemClick: this.onItemClick,
					}),
					View(
						{
							style: {
								height: isIosPlatform ? 60 : 1,
							},
						},
					),
				),
			);
		}

		onItemClick = (item) => {
			if (this.layout)
			{
				this.layout.search.close();
			}

			(this.props.onItemClick ?? handleItemClick)(item);
		};
	}

	SearchList.propTypes = {
		layout: PropTypes.object.isRequired,
		getMenuList: PropTypes.func.isRequired,
		testId: PropTypes.string.isRequired,
		onItemClick: PropTypes.func,
		rightButtons: PropTypes.array,
	};

	module.exports = {
		SearchList,
	};
});
