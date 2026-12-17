/**
 * @module settings-v2/ui/items/src/toggle
 */
jn.define('settings-v2/ui/items/src/toggle', (require, exports, module) => {
	const { SettingSelector, SettingMode } = require('ui-system/blocks/setting-selector');
	const { createTestIdGenerator } = require('utils/test');
	const { ConfirmedValue } = require('settings-v2/ui/items/src/confirmed-value');

	class ToggleItem extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({
				testId: props.testId || 'settings-toggle-item',
				context: this,
			});

			this.confirmedChecked = new ConfirmedValue(props.value);

			this.state = {
				checked: props.value,
			};
		}

		componentWillReceiveProps(props)
		{
			// the page passes the proposed value before it is applied, the pending change settles the position
			if (this.confirmedChecked.hasPending())
			{
				return;
			}

			this.confirmedChecked.reset(props.value);

			this.state = {
				...this.state,
				checked: props.value,
			};
		}

		render()
		{
			const {
				id,
				value,
				disabled,
				...props
			} = this.props;

			return SettingSelector({
				...props,
				testId: this.getTestId(id),
				mode: SettingMode.TOGGLE,
				locked: disabled === true || props.locked === true,
				onClick: this.onChange,
				checked: this.state.checked,
			});
		}

		onChange = async (checked) => {
			const {
				id,
				controller,
				disabled,
				onChange,
			} = this.props;

			if (disabled)
			{
				return;
			}

			this.setState({ checked });

			const { settled, value } = await this.confirmedChecked.apply(
				checked,
				() => onChange?.(id, controller, checked),
			);

			if (settled && value !== this.state.checked)
			{
				this.setState({ checked: value });
			}
		};
	}

	module.exports = {
		ToggleItem,
	};
});
