// the glyph of the header button is taken from the outline set by the styles below
import 'ui.icon-set.outline';

import { SubSection, type SubSectionValue } from 'crm.ai.summary-sub-section';

import { launchSummary, type SummaryLaunchOptions } from './launch';

import './summary-launch.css';

/**
 * The frozen list of the places is passed on as it is: the buttons of the detail headers read it as
 * `BX.Crm.AI.SubSection`, and a page that has the launch has it without asking for anything else.
 */
export { SubSection, type SubSectionValue, type SummaryLaunchOptions };

/**
 * The single point the interface of CRM opens the summary of the client from: the button of a
 * detail header launches the summary by itself.
 */
export class SummaryLaunch
{
	static launch(options: SummaryLaunchOptions): Promise<void>
	{
		return launchSummary(options);
	}
}
