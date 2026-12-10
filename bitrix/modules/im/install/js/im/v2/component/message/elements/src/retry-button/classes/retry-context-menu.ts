import { Loc, Type } from 'main.core';
import { FocusNavigator } from 'ui.a11y';
import { MenuItemDesign, type MenuItemOptions } from 'ui.system.menu';

import { Core } from 'im.v2.application.core';
import { BaseMenu } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';
import { UploadManager } from 'im.v2.lib.uploading';
import { type ImModelMessage } from 'im.v2.model';
import { MessageService } from 'im.v2.provider.service.message';
import { SendingService } from 'im.v2.provider.service.sending';
import {
	type RetryBatchUploadParams,
	UploadingService,
} from 'im.v2.provider.service.uploading';

type RetryComponentParams = {
	batchId?: string,
};

export class RetryContextMenu extends BaseMenu
{
	declare context: ImModelMessage & { dialogId: string };

	constructor()
	{
		super();

		this.id = 'bx-im-message-retry-context-menu';
	}

	getMenuItems(): MenuItemOptions[] | null[]
	{
		return [this.getRetryItem(), this.getDeleteItem()] as MenuItemOptions[];
	}

	getRetryItem(): MenuItemOptions | null
	{
		if (!this.#isOwnMessage() || !this.#hasError())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_MESSAGE_CONTEXT_MENU_RETRY') ?? '',
			onClick: () => {
				this.#retrySend();
				this.menuInstance.close();
			},
		} as unknown as MenuItemOptions;
	}

	getDeleteItem(): MenuItemOptions | null | undefined
	{
		if (!this.#isOwnMessage() || !this.#hasError())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSENGER_MESSAGE_CONTEXT_MENU_DELETE') ?? '',
			design: MenuItemDesign.Alert,
			onClick: async () => {
				this.menuInstance.close();
				const batchId = this.#getBatchId();
				if (batchId)
				{
					const discarded = await UploadingService.getInstance().discardFailedSendBatch(batchId);
					if (!discarded)
					{
						// the server cleanup was not confirmed, so the message stays: saying nothing
						// would look like the delete simply did not work
						Notifier.onDefaultError();

						return;
					}
				}

				this.#moveFocusToDialog();
				const messageService = new MessageService({ chatId: this.context.chatId });
				messageService.deleteMessages([this.context.id as number]);
			},
		} as unknown as MenuItemOptions;
	}

	#isOwnMessage(): boolean
	{
		return this.context.authorId === Core.getUserId();
	}

	#hasError(): boolean
	{
		return this.context.error;
	}

	#hasFiles(): boolean
	{
		return this.context.files.length > 0;
	}

	#retrySend()
	{
		if (this.#hasFiles())
		{
			const uploadingService: UploadingService = UploadingService.getInstance();
			const batchId = this.#getBatchId();
			if (batchId)
			{
				uploadingService.retryBatch(batchId, async (params) => {
					return RetryContextMenuDependencies.upload(params);
				}).catch(() => Notifier.onDefaultError());

				return;
			}

			const uploaderId: string = uploadingService.getUploaderIdByFileId(this.context.files[0]) as string;

			Promise.resolve(uploadingService.retry(uploaderId)).catch(() => Notifier.onDefaultError());

			return;
		}

		this.#retrySendMessage();
	}

	#getBatchId(): string | null
	{
		const componentParams = this.context.componentParams as RetryComponentParams | null;
		const batchId = componentParams?.batchId;

		return Type.isStringFilled(batchId) ? batchId : null;
	}

	#moveFocusToDialog(): void
	{
		const messageContainer = this.target?.closest('.bx-im-message-base__wrap');
		const activeElement = FocusNavigator.getActiveElement(this.target);
		if (
			!Type.isElementNode(messageContainer)
			|| !Type.isElementNode(activeElement)
			|| (activeElement !== this.target && !messageContainer.contains(activeElement))
		)
		{
			return;
		}

		const dialogContainer = this.target?.closest('.bx-im-dialog-chat__scroll-container');
		if (Type.isElementNode(dialogContainer))
		{
			FocusNavigator.focusContainer(dialogContainer as HTMLElement, { preventScroll: true });
		}
	}

	#retrySendMessage()
	{
		void new SendingService().retrySendMessage({
			tempMessageId: this.context.id as string,
			dialogId: this.context.dialogId,
		});
	}
}

export const RetryContextMenuDependencies = {
	upload: (params: RetryBatchUploadParams) => (new UploadManager()).upload(params),
};
