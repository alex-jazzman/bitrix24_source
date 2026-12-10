/* eslint-disable */
declare namespace BX.Tasks.V2.Lib {
	class CheckListCompletionPromptDialog {
		constructor({ snapshot, onComplete, onReturn, onCancel, onClosed, presentation, canCompleteAsIs, }: BX.Tasks.V2.Lib.PromptDialogOptions);
		show(): void;
		close(): void;
		setLoading(loading: boolean, variant?: BX.Tasks.V2.Lib.CompletionVariant): void;
		setError(): void;
		cancel(): void;
		returnToTask(onAfterClose?: () => void): void;
	}
}
