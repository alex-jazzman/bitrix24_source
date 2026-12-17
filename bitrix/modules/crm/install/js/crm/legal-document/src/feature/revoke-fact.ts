import { Dom, Loc } from 'main.core';
import { Button } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { type RegistryService } from '../infrastructure/service/registry-service';
import { type RegistryDetail } from '../types/contracts';

export type RevokeChanged = (record: RegistryDetail | null, message: string) => void;

function loc(key: string): string
{
	return Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${key}`) ?? '';
}

export function confirmRevoke(factId: number, service: RegistryService, onChanged: RevokeChanged): Promise<void>
{
	const initiator = document.activeElement as HTMLElement | null;
	let submitting = false;

	return new Promise((resolve) => {
		const messageBox = new MessageBox({
			title: loc('REVOKE_CONFIRM'),
			message: loc('REVOKE_DESCRIPTION'),
			buttons: MessageBoxButtons.YES_CANCEL,
			yesCaption: loc('REVOKE_CONFIRM_BUTTON'),
			cancelCaption: Loc.getMessage('CRM_LEGAL_DOCUMENT_CANCEL') ?? '',
			popupOptions: {
				closeByEsc: true,
				focusTrap: true,
				events: {
					onPopupClose: () => {
						if (initiator?.isConnected)
						{
							initiator.focus();
						}

						if (!submitting)
						{
							resolve();
						}
					},
				},
			},
			onYes: async () => {
				if (submitting)
				{
					return;
				}
				submitting = true;
				messageBox.getCancelButton().setDisabled(true);
				let record: RegistryDetail | null = null;
				let message = loc('REVOKE_ERROR');
				try
				{
					const response = await service.revoke(factId);
					if (response.errors.length === 0 && response.data?.id === factId)
					{
						record = response.data;
						message = loc('REVOKE_SUCCESS');
					}
					else if (response.errors.some((error) => error.code === 'ALREADY_REVOKED'))
					{
						message = loc('ALREADY_REVOKED');
					}
					else if (response.errors.some((error) => error.code === 'INVALID_STATE'))
					{
						message = loc('REVOKE_INVALID_STATE');
					}
				}
				catch
				{
					message = loc('REVOKE_ERROR');
				}

				if (record === null)
				{
					try
					{
						const response = await service.get(factId);
						if (response.errors.length === 0 && response.data?.id === factId)
						{
							record = response.data;
						}
					}
					catch
					{
						record = null;
					}
				}

				try
				{
					onChanged(record, message);
				}
				finally
				{
					resolve();
				}
			},
		});
		messageBox.getYesButton().setColor(Button.Color.DANGER_DARK);
		const popup = messageBox.getPopupWindow();
		popup.setMinWidth(null);
		popup.setMaxWidth(null);
		Dom.addClass(popup.getPopupContainer(), 'crm-legal-document-revoke-dialog');
		messageBox.show();
	});
}
