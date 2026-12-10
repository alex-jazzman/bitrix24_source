/* eslint-disable */
type ResumeDialogOptions = {
	choice?: ResumeChoice | null;
	isChoiceLocked?: boolean;
	failureReason?: ResumeFailureReasonValue | null;
	onSubmit: (choice: ResumeChoice) => Promise<ResumeSubmitResult>;
	onClose?: () => void;
};

type ResumeChoice = {
	type: string;
	customDate: Date | null;
};

type ResumeFailureReasonValue = typeof BX.Vote.Component.ResumeFailureReason[keyof typeof BX.Vote.Component.ResumeFailureReason];

type ResumeSubmitResult = {
	status: ResumeSubmitStatusValue;
	reason?: ResumeFailureReasonValue;
	message?: string;
	isChoiceLocked?: boolean;
	choice?: ResumeChoice | null;
};

type ResumeSubmitStatusValue = typeof BX.Vote.Component.ResumeSubmitStatus[keyof typeof BX.Vote.Component.ResumeSubmitStatus];

declare namespace BX.Vote.Component {
	class ResumeDialog {
		constructor(options: ResumeDialogOptions);
		show(): void;
		isShown(): boolean;
		close(): void;
		destroy(): void;
		getPopup(): BX.Main.Popup | null;
	}

	const ResumeFailureReason: Readonly<{
		unknownOutcome: "unknownOutcome";
		refused: "refused";
	}>;

	const ResumeSubmitStatus: Readonly<{
		done: "done";
		deadlineInvalid: "deadlineInvalid";
		failed: "failed";
	}>;
}
