/**
 * @module im/messenger/controller/recent/config/src/lib/active-call
 *
 * The single place wiring the active call service into tab configs. The call section is not part
 * of it: each tab places the section among its own ones in the render props.
 */
jn.define('im/messenger/controller/recent/config/src/lib/active-call', (require, exports, module) => {
	const ACTIVE_CALL_SERVICE_EXTENSION = 'im/messenger/controller/recent/service/active-call/common';

	/**
	 * Service descriptor that keeps the active call rows of the tab.
	 * @return {{ extension: string, props: {} }}
	 */
	function createActiveCallServiceConfig()
	{
		return {
			extension: ACTIVE_CALL_SERVICE_EXTENSION,
			props: {},
		};
	}

	module.exports = { createActiveCallServiceConfig };
});
