/**
 * @module layout/ui/buttons/primary
 */
jn.define('layout/ui/buttons/primary', (require, exports, module) => {
	const { BaseButton } = require('layout/ui/buttons');

	class PrimaryButton extends BaseButton
	{
		/**
		 * @override
		 * @param {Parameters<BaseButton['getDesignProps']>[0]} enums
		 * @returns {ReturnType<BaseButton['getDesignProps']>}
		 */
		getDesignProps({ ButtonDesign })
		{
			if (this.isRounded())
			{
				return { design: ButtonDesign.FILLED };
			}

			return { design: ButtonDesign.PLAN_ACCENT };
		}
	}

	module.exports = { PrimaryButton };
});

// todo remove after all global usages in other modules will be cleaned
(() => {
	jnexport(jn.require('layout/ui/buttons/primary').PrimaryButton);
})();
