/**
 * @module bizproc/workflow/details/src/observers-api
 */
jn.define('bizproc/workflow/details/src/observers-api', (require, exports, module) => {
	/**
	 * @typedef {{
	 *     add: (workflowId: string, userIds: number[]) => Promise<unknown>,
	 *     remove: (workflowId: string, observerId: number) => Promise<unknown>,
	 *     list: (workflowId: string) => Promise<unknown>,
	 * }} ObserversApi
	 */

	/**
	 * Transport of bizproc.Workflow.Observer actions. The acting user is the current user on the server,
	 * the HTTP method is set by the JN transport.
	 *
	 * @param {(action: string, config: object) => Promise<{ data: unknown }>} runAction
	 * @return {ObserversApi}
	 */
	const createObserversApi = (runAction) => {
		const call = (action, data) => runAction(action, { data }).then((response) => response?.data);

		return {
			add: (workflowId, userIds) => call('bizproc.Workflow.Observer.add', { workflowId, userIds }),
			remove: (workflowId, observerId) => call('bizproc.Workflow.Observer.delete', { workflowId, observerId }),
			list: (workflowId) => call('bizproc.Workflow.Observer.list', { workflowId }),
		};
	};

	module.exports = {
		createObserversApi,
	};
});
