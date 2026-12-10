import { Runtime, Text, Type } from 'main.core';
import { Api, DocumentProcessingErrorCode } from 'sign.v2.api';

import { CancelDialog } from './cancel-dialog';
import { type DecisionAuthor, showDecisionMadeDialog } from './decision-made-dialog';

export const ProcessingDecisionResult = Object.freeze({
	done: 'done',
	alreadyMade: 'alreadyMade',
	notYet: 'notYet',
	dismissed: 'dismissed',
	failed: 'failed',
});

export type ProcessingDecisionResultType = typeof ProcessingDecisionResult[keyof typeof ProcessingDecisionResult];

const noticeAutoHideDelay = 6000;

type NotificationCenter = { notify(options: { content: string, autoHideDelay: number }): unknown };

type ControllerError = {
	code: string,
	message?: string,
	customData?: DecisionAuthor | null,
};

/**
 * The decision of the representative on a document sent for review without a signature.
 * Both methods answer what became of the document, so the caller knows whether its view is stale:
 * a decision taken by someone else changes the document just as much as one's own.
 */
export class ProcessingDecision
{
	#api: Api = new Api();

	async approve(documentUid: string): Promise<ProcessingDecisionResultType>
	{
		try
		{
			await this.#api.approveDocumentProcessing(documentUid);

			return ProcessingDecisionResult.done;
		}
		catch (error)
		{
			return this.#answerFailure(error);
		}
	}

	openCancelDialog(documentUid: string): Promise<ProcessingDecisionResultType>
	{
		return new Promise((resolve: (result: ProcessingDecisionResultType) => void) => {
			const dialog = new CancelDialog({
				onConfirm: async (reason: string): Promise<void> => {
					try
					{
						await this.#api.cancelDocumentProcessing(documentUid, reason);
						dialog.close();
						resolve(ProcessingDecisionResult.done);
					}
					catch (error)
					{
						if (findError(error, DocumentProcessingErrorCode.reasonRequired))
						{
							dialog.showReasonRequired();

							return;
						}

						if (
							findError(error, DocumentProcessingErrorCode.decisionAlreadyMade)
							|| findError(error, DocumentProcessingErrorCode.decisionNotYet)
						)
						{
							dialog.close();
							resolve(await this.#answerFailure(error));
						}

						// any other failure is already reported by the api, the dialog stays open for another try
					}
				},
				onDismiss: () => resolve(ProcessingDecisionResult.dismissed),
			});
			dialog.show();
		});
	}

	async #answerFailure(error: unknown): Promise<ProcessingDecisionResultType>
	{
		// the page is older than the document: its queue has not reached the representative yet
		const decisionNotYet = findError(error, DocumentProcessingErrorCode.decisionNotYet);
		if (decisionNotYet)
		{
			await showNotice(decisionNotYet.message ?? '');

			return ProcessingDecisionResult.notYet;
		}

		const decisionMade = findError(error, DocumentProcessingErrorCode.decisionAlreadyMade);
		if (!decisionMade)
		{
			return ProcessingDecisionResult.failed;
		}

		await showDecisionMadeDialog(decisionMade.customData ?? null);

		return ProcessingDecisionResult.alreadyMade;
	}
}

async function showNotice(message: string): Promise<void>
{
	if (!Type.isStringFilled(message))
	{
		return;
	}

	try
	{
		const { Center } = await Runtime.loadExtension('ui.notification') as unknown as { Center: NotificationCenter };
		Center.notify({
			content: Text.encode(message),
			autoHideDelay: noticeAutoHideDelay,
		});
	}
	catch (error)
	{
		console.error(error);
	}
}

function findError(error: unknown, code: string): ControllerError | null
{
	const errors: ControllerError[] = (error as { errors?: ControllerError[] } | null)?.errors ?? [];

	return errors.find((item: ControllerError) => item?.code === code) ?? null;
}
