/**
 * @module layout/ui/banner-slot/src/actions
 */
jn.define('layout/ui/banner-slot/src/actions', (require, exports, module) => {
	const { openGoToWeb } = require('actions/go-to-web');
	const { openIntranetInvite } = require('actions/intranet-invite');
	const { Type } = require('type');
	const { normalizeAction } = require('layout/ui/banner-slot/src/normalizer');

	const ANALYTICS_SECTION = 'banner';

	/** The actions of a banner the slot itself knows: shared ones, started with the section of the banner. */
	const CORE_ACTIONS = {
		'intranet.invite': () => openIntranetInvite({ analyticsSection: ANALYTICS_SECTION }),
		'more.goToWeb': () => openGoToWeb({ analyticsSection: ANALYTICS_SECTION }),
	};

	/**
	 * The handler of an action code of a banner. The consumer of the slot overrides the core; `tasks.create`
	 * exists only when the consumer brings it.
	 *
	 * @param {BannerSlotAction} code
	 * @param {Record<string, () => void>} [consumerActions]
	 * @return {(() => void)|null}
	 */
	const resolveAction = (code, consumerActions = {}) => {
		if (Type.isPlainObject(code))
		{
			const action = normalizeAction(code);

			return action === null ? null : () => Application.openUrl(action.url);
		}

		const consumerAction = consumerActions?.[code];
		if (Type.isFunction(consumerAction))
		{
			return () => consumerAction();
		}

		const coreAction = Object.hasOwn(CORE_ACTIONS, code) ? CORE_ACTIONS[code] : null;
		if (coreAction === null)
		{
			return null;
		}

		return () => {
			void coreAction();
		};
	};

	module.exports = { resolveAction };
});
