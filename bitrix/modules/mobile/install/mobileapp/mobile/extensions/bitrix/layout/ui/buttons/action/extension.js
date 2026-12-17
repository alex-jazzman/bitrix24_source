/**
 * @module layout/ui/buttons/action
 */
jn.define('layout/ui/buttons/action', (require, exports, module) => {
	const { BaseButton } = require('layout/ui/buttons');

	class ActionButton extends BaseButton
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
				return { design: ButtonDesign.OUTLINE_ACCENT_1 };
			}

			return { design: ButtonDesign.PLAIN_NO_ACCENT };
		}
	}

	module.exports = { ActionButton };
});

// todo remove after all global usages in other modules will be cleaned
(() => {
	jnexport(jn.require('layout/ui/buttons/action').ActionButton);
})();
