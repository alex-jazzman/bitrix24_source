import { Backend } from '../../infrastructure/service/backend/backend';
import { notifyError } from '../../lib/notify/notify';

/**
 * The two personal switches. Each is written on its own and neither touches the other: the employee
 * who turned the automation off still decides whether they hear about the decisions of the sets their
 * heads handed them.
 *
 * The switch the editor shows moves right away and comes back to where it was if the server refused:
 * a refusal answers with null, and the editor knows better than the call where the switch stood.
 */

export async function setAutomationEnabled(enabled: boolean): Promise<boolean | null>
{
	try
	{
		return await Backend.setUserSwitch(enabled);
	}
	catch (error)
	{
		notifyError(error instanceof Error ? error.message : '');

		return null;
	}
}

export async function setNotifyEnabled(enabled: boolean): Promise<boolean | null>
{
	try
	{
		return await Backend.setNotifySwitch(enabled);
	}
	catch (error)
	{
		notifyError(error instanceof Error ? error.message : '');

		return null;
	}
}
