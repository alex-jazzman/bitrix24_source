/**
 * @module layout/ui/buttons/cancel
 */
jn.define('layout/ui/buttons/cancel', (require, exports, module) => {
	const { BaseButton } = require('layout/ui/buttons');

	class CancelButton extends BaseButton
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
				return { design: ButtonDesign.OUTLINE };
			}

			return { design: ButtonDesign.PLAIN };
		}
	}

	module.exports = { CancelButton };
});

// todo remove after all global usages in other modules will be cleaned
(() => {
	jnexport(jn.require('layout/ui/buttons/cancel').CancelButton);
})();
