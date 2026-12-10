import { Uri } from 'main.core';
import { sendData } from 'ui.analytics';

export class Analytics
{
	#code: string;
	#category: string;

	constructor(code: string, category: string)
	{
		this.#code = code;
		this.#category = category;
	}

	sendByEventName(event: string, additionalParameter: string | null | undefined = null): void
	{
		sendData({
			tool: 'InfoHelper',
			category: this.#category,
			type: this.#code,
			event,
			c_section: new Uri(document.location.href).getPath(),
			// Legacy: null is sent as is and serialized by ui.analytics.
			p1: additionalParameter as string,
		});
	}
}
