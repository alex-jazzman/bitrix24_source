import { type Button } from 'ui.buttons';

import { type MigrationEntryOutcome } from './control-panel';

const pending: WeakSet<Button> = new WeakSet();

export async function runMigrationAction(
	button: Button,
	action: () => Promise<MigrationEntryOutcome>,
): Promise<MigrationEntryOutcome | null>
{
	if (pending.has(button))
	{
		return null;
	}

	pending.add(button);
	button.setDisabled(true);
	button.setWaiting(true);

	try
	{
		return await action();
	}
	finally
	{
		pending.delete(button);
		button.setWaiting(false);
		button.setDisabled(false);
	}
}
