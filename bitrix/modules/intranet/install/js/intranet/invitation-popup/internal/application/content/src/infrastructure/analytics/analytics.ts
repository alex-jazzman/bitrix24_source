import { sendData } from 'ui.analytics';

import { type PopupAnalyticsContext } from '../../const/analytics';

export function trackPopupAction(event: string, options: PopupAnalyticsContext): void
{
	try
	{
		sendData({
			tool: 'Invitation',
			category: 'invitation',
			event,
			c_section: options.section,
			...(options.subSection === undefined ? {} : { c_sub_section: options.subSection }),
		});
	}
	catch
	{
		// Analytics must not block invitation flow.
	}
}
