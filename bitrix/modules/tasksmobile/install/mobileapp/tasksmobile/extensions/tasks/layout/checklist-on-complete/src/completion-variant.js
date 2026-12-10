/**
 * @module tasks/layout/checklist-on-complete/src/completion-variant
 */
jn.define('tasks/layout/checklist-on-complete/src/completion-variant', (require, exports, module) => {
	const CompletionVariant = Object.freeze({
		CHECKLIST: 'checklist',
		AS_IS: 'asIs',
	});

	/**
	 * @param {ChecklistOnCompleteState} state
	 * @param {ChecklistOnCompleteVariant} variant
	 * @return {{ disabled: boolean, loading: boolean, isRetry: boolean }}
	 */
	const getVariantButtonState = ({ pendingVariant, failedVariant }, variant) => {
		const isRequestRunning = pendingVariant !== null && pendingVariant !== undefined;

		return {
			disabled: isRequestRunning,
			loading: isRequestRunning && pendingVariant === variant,
			isRetry: !isRequestRunning && failedVariant === variant,
		};
	};

	module.exports = {
		CompletionVariant,
		getVariantButtonState,
	};
});
