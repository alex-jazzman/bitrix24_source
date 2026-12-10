import { QueuedLauncher } from './queued-launcher';

const TOUR_QUEUE_ID = 'im-folder-all-onboarding-tour';

export class TourLauncher extends QueuedLauncher
{
	constructor()
	{
		super(TOUR_QUEUE_ID);
	}
}
