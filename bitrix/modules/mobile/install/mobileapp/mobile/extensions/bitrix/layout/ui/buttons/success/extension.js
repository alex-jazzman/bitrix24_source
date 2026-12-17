/**
 * @module layout/ui/buttons/success
 */
jn.define('layout/ui/buttons/success', (require, exports, module) => {
	const { BaseButton } = require('layout/ui/buttons');

	class SuccessButton extends BaseButton
	{
		/**
		 * @override
		 * @param {Parameters<BaseButton['getDesignProps']>[0]} enums
		 * @returns {ReturnType<BaseButton['getDesignProps']>}
		 */
		getDesignProps({ ButtonDesign, Color })
		{
			if (this.isRounded())
			{
				return {
					design: ButtonDesign.FILLED,
					backgroundColor: Color.accentMainSuccess,
				};
			}

			return {
				design: ButtonDesign.PLAIN,
				color: Color.accentMainSuccess,
			};
		}
	}

	module.exports = { SuccessButton };
});

// todo remove after all global usages in other modules will be cleaned
(() => {
	jnexport(jn.require('layout/ui/buttons/success').SuccessButton);
})();
