const MIGRATION_BLOCKED_ERROR_CODE = 'MAILBOX_MIGRATION_ACTION_BLOCKED';

function hasErrorCode(error, code)
{
	const errors = Array.isArray(error?.errors) ? error.errors : [error];

	return errors.some((item) => item?.code === code);
}

export function changeFolderSortMode({
	mailboxId,
	mode,
	getCurrentMode,
	applyMode,
	closeMenu,
	request,
	notify,
	isMigrationActive,
	unavailableMessage,
	saveErrorMessage,
})
{
	const previousMode = getCurrentMode();
	closeMenu();

	if (mailboxId > 0 && isMigrationActive(mailboxId))
	{
		notify(unavailableMessage);

		return Promise.resolve(false);
	}

	applyMode(mode);

	return request('mail.mailboxsettings.saveFolderSortMode', {
		data: { mailboxId, mode },
	}).then(() => true).catch((error) => {
		notify(
			hasErrorCode(error, MIGRATION_BLOCKED_ERROR_CODE)
				? unavailableMessage
				: saveErrorMessage,
		);

		if (getCurrentMode() === mode)
		{
			applyMode(previousMode);
		}

		return false;
	});
}
