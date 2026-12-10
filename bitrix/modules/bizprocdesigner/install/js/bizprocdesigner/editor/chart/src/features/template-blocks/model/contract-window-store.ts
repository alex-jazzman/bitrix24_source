/**
 * The request for the window «Inputs and outputs of the block».
 *
 * The window is mounted once by the application and shows whatever definition the request names, so the
 * strip of the scope, a pin and a usage open it the same way. A request for the window already open on
 * the same definition does not reopen it: it only moves the selection, and the draft stays as it is.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { defineStore } from 'ui.vue3.pinia';

/**
 * @typedef {{direction: 'input'|'output', portId: ?string}} ContractSelection
 * A port of the direction, or all of them when portId is null.
 */

/**
 * @typedef {{definitionId: string, usageId: ?string, selection: ContractSelection, focusTarget?: ?Object}}
 *   ContractWindowRequest
 */

/**
 * @param {?Partial<ContractSelection>} selection
 * @returns {ContractSelection}
 */
function normalizeSelection(selection)
{
	return {
		direction: selection?.direction === 'output' ? 'output' : 'input',
		portId: selection?.portId ?? null,
	};
}

export const useContractWindowStore = defineStore('bizprocdesigner-editor-template-block-contract-window', {
	state: () => ({
		/** @type {?ContractWindowRequest} */
		request: null,
	}),
	getters: {
		isOpen: (state) => state.request !== null,
	},
	actions: {
		/**
		 * @param {{definitionId: string, usageId?: ?string, selection?: ?Partial<ContractSelection>,
		 *   focusTarget?: ?Object}} request
		 */
		open(request)
		{
			const selection = normalizeSelection(request.selection);
			if (this.request?.definitionId === request.definitionId)
			{
				this.request.selection = selection;
				if (request.focusTarget)
				{
					this.request.focusTarget = request.focusTarget;
				}
				else
				{
					delete this.request.focusTarget;
				}

				return;
			}

			this.request = {
				definitionId: request.definitionId,
				usageId: request.usageId ?? null,
				selection,
				...(request.focusTarget ? { focusTarget: request.focusTarget } : {}),
			};
		},
		/**
		 * @param {Partial<ContractSelection>} selection
		 */
		select(selection)
		{
			if (this.request)
			{
				this.request.selection = normalizeSelection(selection);
			}
		},
		close()
		{
			this.request = null;
		},
	},
});
