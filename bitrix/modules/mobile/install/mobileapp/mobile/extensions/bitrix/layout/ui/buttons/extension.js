/**
 * @module layout/ui/buttons
 */
jn.define('layout/ui/buttons', (require, exports, module) => {
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Color } = require('tokens');

	/**
	 * Legacy button rendered by the design-system Button.
	 *
	 * @extends {LayoutComponent<BaseButtonProps, void>}
	 */
	class BaseButton extends LayoutComponent
	{
		render()
		{
			const { text, onClick, icon } = this.props;
			const style = this.props.style || {};
			const testId = this.props.testId || this.constructor.name.toUpperCase();

			const props = {
				testId,
				text,
				onClick,
				rounded: this.isRounded(),
				size: ButtonSize.L,
				stretched: true,
				...this.getDesignProps({ ButtonDesign, Color }),
			};

			if (style.button)
			{
				props.style = style.button;
			}

			if (typeof icon === 'string')
			{
				console.warn('BaseButton: string icon is not supported, pass Icon');
			}
			else if (icon)
			{
				props.leftIcon = icon;
			}

			return Button(props);
		}

		/**
		 * @returns {boolean}
		 */
		isRounded()
		{
			return BX.prop.getBoolean(this.props, 'rounded', false);
		}

		/**
		 * Design of the DS Button; inheritors override it and get the DS enums as the argument.
		 *
		 * @param {{ ButtonDesign: typeof ButtonDesign, Color: typeof Color }} enums
		 * @returns {{ design: ButtonDesign, color?: Color, backgroundColor?: Color }}
		 */
		getDesignProps(enums)
		{
			return {
				design: this.isRounded() ? enums.ButtonDesign.OUTLINE : enums.ButtonDesign.PLAIN,
			};
		}
	}

	module.exports = { BaseButton };
});

// todo remove after all global usages in other modules will be cleaned
(() => {
	jnexport(jn.require('layout/ui/buttons').BaseButton);
})();
