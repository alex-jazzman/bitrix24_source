/**
 * @module settings-v2/ui/page
 */
jn.define('settings-v2/ui/page', (require, exports, module) => {
	const { Indent } = require('tokens');
	const { createTestIdGenerator } = require('utils/test');
	const { AreaList } = require('ui-system/layout/area-list');
	const { Area } = require('ui-system/layout/area');
	const { Box } = require('ui-system/layout/box');
	const { Color } = require('tokens');
	const { Type } = require('type');
	const { SettingItemType } = require('settings-v2/const');
	const { ItemFactory } = require('settings-v2/ui/items');

	/**
	 * @class SettingsPage
	 */
	class SettingsPage extends LayoutComponent
	{
		/**
		 * @param {SettingPage} props
		 * @param {Array<SettingItem>} props.items
		 * @param {Function} props.openPage
		 * @param {String} props.testId
		 */
		constructor(props)
		{
			super(props);
			this.mounted = false;
			this.settingsDataLoaded = false;
			this.pendingSettingsDataChanges = [];
			this.loadedControllerItemIds = new Set();
			this.closeHandlers = [];

			this.getTestId = createTestIdGenerator({
				testId: props.testId || 'settings',
				context: this,
			});

			this.items = this.props?.items || [];

			this.initState();
		}

		initState()
		{
			this.state = {
				itemsValues: {},
				isLoading: true,
			};
		}

		componentDidMount()
		{
			this.mounted = true;
			void this.load();
		}

		componentWillUnmount()
		{
			this.mounted = false;
			this.pendingSettingsDataChanges = [];
			this.closeHandlers.splice(0).forEach((handler) => handler());
		}

		async load()
		{
			const settingsData = await this.loadSettingsData();
			if (!this.mounted)
			{
				return;
			}

			this.items = this.prepareItems(this.items, settingsData);
			await this.loadItemsValues(this.items);
			while (this.pendingSettingsDataChanges.length > 0)
			{
				if (!this.mounted)
				{
					return;
				}

				const { settingsData: pendingSettingsData, options } = this.pendingSettingsDataChanges.shift();
				await this.applySettingsData(pendingSettingsData, false, options);
			}
			if (!this.mounted)
			{
				return;
			}
			this.settingsDataLoaded = true;

			if (this.mounted)
			{
				this.setState({
					isLoading: false,
				});
			}
		}

		async loadSettingsData()
		{
			const { requestSettingsData, ...other } = this.props;

			return requestSettingsData?.({
				...other,
				onSettingsDataChange: this.onSettingsDataChange,
				addCloseHandler: this.addCloseHandler,
			}) ?? null;
		}

		/**
		 * Lets the page structure drop what it has bound to this page, e.g. a subscription
		 * of a controller that outlives the page.
		 *
		 * @param {function(): void} handler
		 */
		addCloseHandler = (handler) => {
			this.closeHandlers.push(handler);
		};

		onSettingsDataChange = async (settingsData, options = {}) => {
			if (!this.mounted)
			{
				return false;
			}

			if (!this.settingsDataLoaded)
			{
				this.pendingSettingsDataChanges.push({ settingsData, options });

				return true;
			}

			await this.applySettingsData(settingsData, true, options);

			return true;
		};

		async applySettingsData(settingsData, render = true, options = {})
		{
			if (options.preserveItems !== true)
			{
				this.items = this.prepareItems(this.items, settingsData);
				await this.loadItemsValues(this.items);
			}

			const controllerValues = options.controllerValues ?? {};
			this.state.itemsValues = {
				...this.state.itemsValues,
				...controllerValues,
			};

			if (render && this.mounted)
			{
				this.setState({});
			}
		}

		async loadItemsValues(items)
		{
			await this.loadItemsValuesRecursive(items, new Set());
		}

		async loadItemsValuesRecursive(items, currentItemIds)
		{
			await Promise.all(items.map(async (item) => {

				if (item.controller)
				{
					if (currentItemIds.has(item.id))
					{
						console.error(`item.id must be unique: "${item.id}" is not uniq`);
					}
					currentItemIds.add(item.id);

					if (!this.loadedControllerItemIds.has(item.id))
					{
						this.loadedControllerItemIds.add(item.id);
						try
						{
							this.state.itemsValues[item.id] = await item.controller.get();
						}
						catch (error)
						{
							this.loadedControllerItemIds.delete(item.id);

							throw error;
						}
					}
				}

				if (Type.isArrayFilled(item.items))
				{
					await this.loadItemsValuesRecursive(item.items, currentItemIds);
				}
			}));
		}

		prepareItems(items, settingsData)
		{
			const preparedItems = items.map((item) => {
				if (item.prepareItems)
				{
					item.items = item.prepareItems(settingsData);
				}

				return item;
			});

			return this.filterItems(preparedItems, settingsData);
		}

		filterItems(items, settingsData)
		{
			items.forEach((item) => {
				if (Type.isArrayFilled(item.items))
				{
					item.items = this.filterItems(item.items, settingsData);
				}
			});

			return items.filter((item) => {
				if (item.prefilter)
				{
					return item.prefilter(settingsData);
				}

				return true;
			});
		}

		onChangeItemValue = (id, controller, value) => {
			if (controller.isDisabled?.() === true)
			{
				return;
			}

			const applying = controller.set(value);

			this.state.itemsValues = {
				...this.state.itemsValues,
				[id]: value,
			};

			return applying;
		};

		render()
		{
			return Box(
				{
					testId: this.getTestId('page'),
					style: {
						justifyContent: 'center',
					},
				},
				this.renderContent(),
			);
		}

		renderContent()
		{
			if (this.state.isLoading)
			{
				return this.renderLoader();
			}

			return AreaList(
				{
					testId: this.getTestId('list'),
				},
				...this.renderItems(this.items),
			);
		}

		renderLoader()
		{
			return Loader({
				style: {
					width: 50,
					height: 50,
					alignSelf: 'center',
				},
				tintColor: Color.base3,
				animating: true,
				size: 'small',
				testId: this.getTestId('loader'),
			});
		}

		renderItems(items)
		{
			const lastItemIndex = items.length - 1;

			return items.map(
				(item, index) => this.renderItem(item, item.divider ?? index !== lastItemIndex),
			).filter(Boolean);
		}

		renderItem(item, showDivider)
		{
			if (item.type === SettingItemType.SECTION)
			{
				if (!Type.isArrayFilled(item.items))
				{
					return null;
				}

				return Area(
					{
						testId: this.getTestId(item.id),
						title: item.title,
						divider: showDivider,
					},
					...this.renderItems(item.items),
				);
			}
			const hidden = item.controller && Type.isNil(this.state.itemsValues[item.id]);

			if (hidden)
			{
				return null;
			}

			return ItemFactory.make(this.getItemProps(item, showDivider));
		}

		getItemProps(item, showDivider)
		{
			const { openPage } = this.props;

			return {
				...item,
				divider: showDivider,
				disabled: item.disabled === true || item.controller?.isDisabled?.() === true,
				value: this.state.itemsValues[item.id] ?? null,
				onChange: this.onChangeItemValue,
				onClick: item.nextPage
					? () => {
						openPage(item.nextPage, item.nextPageParams);
					}
					: item.onClick,
				style: {
					paddingVertical: Indent.XL.toNumber(),
				},
				iconColor: item.iconColor ?? Color.accentMainPrimary,
			};
		}
	}

	module.exports = {
		SettingsPage,
	};
});
