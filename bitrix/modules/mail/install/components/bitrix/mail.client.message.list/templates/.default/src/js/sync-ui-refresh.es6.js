import { Reflection, Type } from 'main.core';

const namespaceMailHome = Reflection.namespace('BX.Mail.Home');

export function requestUiRefresh(mailboxId)
{
	try
	{
		if (Type.isFunction(window.BXMailMailbox?.requestUiRefresh))
		{
			window.BXMailMailbox.requestUiRefresh(mailboxId);

			return;
		}

		if (namespaceMailHome.MessageList?.requestSyncUiRefresh(mailboxId))
		{
			return;
		}

		namespaceMailHome.Grid?.reloadTable();
	}
	catch
	{
		// UI refresh must not interrupt mailbox synchronization.
	}
}
