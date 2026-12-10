/* eslint-disable */
type ProcessingDecisionResultType = typeof BX.Sign.V2.B2e.ProcessingDecisionResult[keyof typeof BX.Sign.V2.B2e.ProcessingDecisionResult];

declare namespace BX.Sign.V2.B2e {
	/**
	 * The decision of the representative on a document sent for review without a signature.
	 * Both methods answer what became of the document, so the caller knows whether its view is stale:
	 * a decision taken by someone else changes the document just as much as one's own.
	 */
	class ProcessingDecision {
		approve(documentUid: string): Promise<ProcessingDecisionResultType>;
		openCancelDialog(documentUid: string): Promise<ProcessingDecisionResultType>;
	}

	const ProcessingDecisionResult: Readonly<{
		done: "done";
		alreadyMade: "alreadyMade";
		notYet: "notYet";
		dismissed: "dismissed";
		failed: "failed";
	}>;
}
