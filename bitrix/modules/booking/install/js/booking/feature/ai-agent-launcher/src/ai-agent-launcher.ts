import { aiAgentService } from 'booking.infrastructure.service.ai-agent';

import { prepareChannel } from './lib/pull-subscription';
import { type AiAgentLaunchResult, type RejectedLaunch } from './types';

const SETUP_TEMPLATE_FAILURE = 'bizproc.setup-template extension is not available';

export class AiAgentLauncherFeature
{
	async launch(): Promise<AiAgentLaunchResult>
	{
		try
		{
			await prepareChannel();
		}
		catch (error)
		{
			console.error(SETUP_TEMPLATE_FAILURE, error);

			return {
				success: false,
				errors: [
					{
						message: SETUP_TEMPLATE_FAILURE,
						code: '',
						customData: {},
					},
				],
			};
		}

		const [launchError] = await aiAgentService.launch();

		if (launchError !== null)
		{
			return {
				success: false,
				errors: (launchError as RejectedLaunch | null | undefined)?.errors ?? [],
			};
		}

		return {
			success: true,
			errors: [],
		};
	}
}

export const aiAgentLauncherFeature: AiAgentLauncherFeature = new AiAgentLauncherFeature();
