/**
 * @module layout/ui/detail-card/toolbar/actions-panel
 */
jn.define('layout/ui/detail-card/toolbar/actions-panel', (require, exports, module) => {
	const { throttle } = require('utils/function');
	const { get } = require('utils/object');
	const { ButtonsToolbar } = require('layout/ui/buttons-toolbar');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');

	const ButtonTypes = {
		PRIMARY: 'primary',
		SECONDARY: 'secondary',
	};

	/**
	 * @extends {LayoutComponent<ActionsPanelProps, ActionsPanelState>}
	 */
	class ActionsPanel extends LayoutComponent
	{
		/**
		 * @param {ActionsPanelProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				visible: false,
			};

			this.setModel(this.props.model);

			this.handleActionClick = throttle(this.handleActionClick, 500, this);
		}

		/**
		 * @param {ActionsPanelProps} newProps
		 */
		componentWillReceiveProps(newProps)
		{
			this.setModel(newProps.model);
		}

		/**
		 * @param {ActionsPanelModel|null} [model]
		 */
		setModel(model)
		{
			this.model = model;
		}

		show()
		{
			if (this.state.visible !== true)
			{
				this.setState({ visible: true });
			}
		}

		hide()
		{
			if (this.state.visible !== false)
			{
				this.setState({ visible: false });
			}
		}

		/**
		 * @returns {number}
		 */
		getSafeAreaBottomHeight()
		{
			if (Application.getPlatform() === 'android')
			{
				return 0;
			}

			return get(device.screen, ['safeArea', 'bottom'], 0);
		}

		/**
		 * @param {boolean} visible
		 * @returns {number}
		 */
		getHeight(visible)
		{
			if (!visible)
			{
				return 0;
			}

			return 58 + this.getSafeAreaBottomHeight();
		}

		render()
		{
			const { visible } = this.state;

			return View(
				{
					style: {
						position: 'absolute',
						left: 0,
						right: 0,
						bottom: 0,
						height: this.getHeight(visible),
					},
				},
				visible && ButtonsToolbar({
					safeArea: visible,
					buttons: this.prepareButtons(),
				}),
			);
		}

		/**
		 * @returns {Array<ReturnType<typeof Button>>}
		 */
		prepareButtons()
		{
			const filteredItems = this.props.actions.filter((action) => action.onActiveCallback(this.props.item));

			return (
				filteredItems
					.map((action) => Button({
						testId: 'PRIMARYBUTTON',
						design: ButtonDesign.PLAN_ACCENT,
						size: ButtonSize.L,
						stretched: true,
						text: action.title,
						onClick: () => this.handleActionClick(action),
					}))
			);
		}

		/**
		 * @param {ActionsPanelAction} action
		 */
		handleActionClick(action)
		{
			this.props.onActionStart(action);

			action
				.onClickCallback(this.model)
				.then((data) => this.props.onActionSuccess(action, data))
				.catch((data) => this.props.onActionFailure(action, data))
			;
		}
	}

	module.exports = {
		ActionsPanel,
		ButtonTypes,
	};
});
