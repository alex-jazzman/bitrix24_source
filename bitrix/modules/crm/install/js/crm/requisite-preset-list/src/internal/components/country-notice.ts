import { Dom, Event } from 'main.core';
import { Alert, AlertDesign } from 'ui.system.alert';
import { type CountryNoticeData } from '../../types';

import './country-notice.css';

export class CountryNotice
{
	#alert: Alert;
	#accept: HTMLButtonElement;
	#reject: HTMLButtonElement;
	#close: HTMLButtonElement | null;
	#onAccept: () => void;
	#onReject: () => void;

	constructor(data: CountryNoticeData, onAccept: () => void, onReject: () => void, onHide: () => void)
	{
		const content = document.createElement('div');
		const title = document.createElement('strong');
		title.textContent = data.title;
		const description = document.createElement('p');
		description.className = 'crm-requisite-preset-list__country-notice-description';
		description.textContent = data.text;
		this.#accept = document.createElement('button');
		this.#accept.type = 'button';
		this.#accept.textContent = data.acceptText;
		this.#onAccept = onAccept;
		this.#onReject = onReject;
		Event.bind(this.#accept, 'click', onAccept);
		this.#reject = document.createElement('button');
		this.#reject.type = 'button';
		this.#reject.textContent = data.rejectText;
		Event.bind(this.#reject, 'click', onReject);
		content.append(title, description, this.#accept, this.#reject);
		this.#alert = new Alert({
			design: AlertDesign.tintedWarning,
			content,
			hasCloseButton: true,
			events: { closeButtonClick: onHide },
		});
		Dom.addClass(this.#alert.render(), 'crm-requisite-preset-list__country-notice');
		this.#close = this.#alert.render().querySelector('.ui-system-alert__close-button');
		this.#close?.setAttribute('aria-label', data.hideText);
	}

	render(): HTMLElement
	{
		return this.#alert.render();
	}

	setPending(pending: boolean): void
	{
		this.#accept.disabled = pending;
		this.#reject.disabled = pending;
		if (this.#close)
		{
			this.#close.disabled = pending;
		}
	}

	destroy(): void
	{
		Event.unbind(this.#accept, 'click', this.#onAccept);
		Event.unbind(this.#reject, 'click', this.#onReject);
		this.#alert.destroy();
	}
}
