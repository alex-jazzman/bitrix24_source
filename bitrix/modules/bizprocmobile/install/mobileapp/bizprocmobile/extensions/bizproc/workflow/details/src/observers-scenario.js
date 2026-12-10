/**
 * @module bizproc/workflow/details/src/observers-scenario
 */
jn.define('bizproc/workflow/details/src/observers-scenario', (require, exports, module) => {
	const { Loc } = require('loc');
	const {
		readPayload,
		readObserversPayload,
		selectNewObserverIds,
	} = require('bizproc/workflow/details/src/observers-model');

	/**
	 * @typedef {import('./observers-model').ObserverItem} ObserverItem
	 * @typedef {import('./observers-model').ObserversPayload} ObserversPayload
	 * @typedef {import('./observers-api').ObserversApi} ObserversApi
	 * @typedef {{ confirmed: boolean, selected: Array<{ id: unknown }> }} SelectorResult
	 * @typedef {{ items: ObserverItem[], canEdit: boolean, busy: boolean }} ObserversState
	 */

	const ERROR_PHRASES = {
		ACCESS_DENIED: 'M_BP_WORKFLOW_DETAILS_OBSERVERS_ERROR_ACCESS_DENIED',
		USER_NOT_FOUND: 'M_BP_WORKFLOW_DETAILS_OBSERVERS_ERROR_USER_NOT_FOUND',
		WORKFLOW_NOT_FOUND: 'M_BP_WORKFLOW_DETAILS_OBSERVERS_ERROR_WORKFLOW_NOT_FOUND',
		LIMIT_EXCEEDED: 'M_BP_WORKFLOW_DETAILS_OBSERVERS_ERROR_LIMIT_EXCEEDED',
	};
	const COMMON_ERROR_PHRASE = 'M_BP_WORKFLOW_DETAILS_OBSERVERS_ERROR_COMMON';

	/**
	 * @param {unknown} failure
	 * @return {string[]}
	 */
	const getErrorCodes = (failure) => {
		const errors = failure?.errors;
		if (!Array.isArray(errors))
		{
			return [];
		}

		return errors
			.map((error) => error?.code)
			.filter((code) => typeof code === 'string')
		;
	};

	/**
	 * Only the first code is used; the text of the server is never shown.
	 *
	 * @param {string[]} codes
	 * @return {string}
	 */
	const getErrorPhrase = (codes) => {
		const code = Array.isArray(codes) ? codes[0] : undefined;
		const key = Object.hasOwn(ERROR_PHRASES, code) ? ERROR_PHRASES[code] : COMMON_ERROR_PHRASE;

		return Loc.getMessage(key);
	};

	class ObserversScenario
	{
		/**
		 * @param {{
		 *     workflowId: string,
		 *     initial: ObserversPayload,
		 *     api: ObserversApi,
		 *     selectUsers: () => Promise<SelectorResult>,
		 *     onError: (message: string) => void,
		 * }} props
		 */
		constructor({ workflowId, initial, api, selectUsers, onError })
		{
			this.workflowId = workflowId;
			this.api = api;
			this.selectUsers = selectUsers;
			this.onError = onError;
			this.listeners = new Set();

			/** @type {ObserversState} */
			this.state = {
				items: [...initial.items],
				canEdit: initial.canEdit === true,
				busy: false,
			};
		}

		/**
		 * @return {ObserversState}
		 */
		getState()
		{
			return {
				...this.state,
				items: [...this.state.items],
			};
		}

		/**
		 * @param {(state: ObserversState) => void} listener
		 * @return {() => void}
		 */
		subscribe(listener)
		{
			this.listeners.add(listener);

			return () => {
				this.listeners.delete(listener);
			};
		}

		/**
		 * @return {Promise<void>}
		 */
		async add()
		{
			if (this.state.busy)
			{
				return;
			}

			this.#setState({ busy: true });

			let result = null;
			try
			{
				result = await this.selectUsers();
			}
			catch
			{
				result = null;
			}

			const added = result?.confirmed === true
				? selectNewObserverIds(result.selected, this.state.items)
				: [];

			if (added.length === 0)
			{
				this.#setState({ busy: false });

				return;
			}

			await this.#run(() => this.api.add(this.workflowId, added));
		}

		/**
		 * @param {number} observerId
		 * @return {Promise<void>}
		 */
		async remove(observerId)
		{
			if (this.state.busy)
			{
				return;
			}

			this.#setState({ busy: true });

			await this.#run(() => this.api.remove(this.workflowId, observerId));
		}

		/**
		 * One change request; on a failure — one message and one reread of the list.
		 *
		 * @param {() => Promise<unknown>} request
		 * @return {Promise<void>}
		 */
		async #run(request)
		{
			let failure = null;
			try
			{
				const answer = readPayload(await request());
				if (answer)
				{
					this.#setState({ items: answer.items, canEdit: answer.canEdit, busy: false });

					return;
				}
			}
			catch (error)
			{
				failure = error;
			}

			this.onError(getErrorPhrase(getErrorCodes(failure)));

			let reread = null;
			try
			{
				reread = readPayload(await this.api.list(this.workflowId));
			}
			catch
			{
				reread = null;
			}

			if (reread)
			{
				this.#setState({ items: reread.items, canEdit: reread.canEdit, busy: false });
			}
			else
			{
				this.#setState({ busy: false });
			}
		}

		/**
		 * @param {Partial<ObserversState>} patch
		 */
		#setState(patch)
		{
			this.state = { ...this.state, ...patch };
			this.listeners.forEach((listener) => listener(this.getState()));
		}
	}

	/**
	 * @param {{
	 *     responseData: unknown,
	 *     workflowId: string,
	 *     api: ObserversApi,
	 *     selectUsers: () => Promise<SelectorResult>,
	 *     onError: (message: string) => void,
	 * }} props
	 * @return {ObserversScenario|null}
	 */
	const createObserversScenario = ({ responseData, workflowId, api, selectUsers, onError }) => {
		const initial = readObserversPayload(responseData);
		if (!initial)
		{
			return null;
		}

		return new ObserversScenario({ workflowId, initial, api, selectUsers, onError });
	};

	module.exports = {
		getErrorCodes,
		getErrorPhrase,
		ObserversScenario,
		createObserversScenario,
	};
});
