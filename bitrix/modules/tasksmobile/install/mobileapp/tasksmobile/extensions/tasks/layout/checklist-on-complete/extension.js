/**
 * @module tasks/layout/checklist-on-complete
 */
jn.define('tasks/layout/checklist-on-complete', (require, exports, module) => {
	const { BottomSheet } = require('bottom-sheet');
	const { Loc } = require('loc');
	const { showErrorToast } = require('toast');
	const { Color } = require('tokens');
	const {
		ChecklistOnCompleteView,
	} = require('tasks/layout/checklist-on-complete/src/view');

	class ChecklistOnComplete
	{
		/**
		 * @param {ChecklistOnCompleteOptions} options
		 * @return {Promise<ChecklistOnCompleteResult>}
		 */
		static open(options)
		{
			return new Promise((resolve, reject) => {
				let bottomSheet = null;
				let isOutcomeSettled = false;
				const settleOutcome = (outcome) => {
					if (isOutcomeSettled)
					{
						return;
					}

					isOutcomeSettled = true;
					resolve(outcome);
				};
				const component = new ChecklistOnCompleteView({
					...options,
					closeBottomSheet: () => bottomSheet?.close(),
					resolveOutcome: settleOutcome,
				});
				bottomSheet = new BottomSheet({
					component: (widget) => {
						component.setLayoutWidget(widget);
						widget.on('onViewHidden', component.handleViewHidden);
						widget.on('onViewRemoved', component.handleViewRemoved);

						return component;
					},
				})
					.setParentWidget(options.parentWidget ?? PageManager)
					.setBackgroundColor(Color.bgSecondary.toHex())
					.setNavigationBarColor(Color.bgSecondary.toHex())
					.enableForceDismissOnSwipeDown()
					.disableHorizontalSwipe()
					.enableSwipe()
					.enableResizeContent()
					.disableOnlyMediumPosition()
				;

				void bottomSheet.openOrThrow().catch((error) => {
					if (isOutcomeSettled)
					{
						return;
					}

					isOutcomeSettled = true;
					console.error(error);
					reject(error);

					try
					{
						showErrorToast(
							{
								message: Loc.getMessage('M_TASKS_CHECKLIST_ON_COMPLETE_ERROR'),
								time: 4,
							},
							options.parentWidget ?? PageManager,
						);
					}
					catch (toastError)
					{
						console.error(toastError);
					}
				});
			});
		}
	}

	module.exports = {
		ChecklistOnComplete,
	};
});
