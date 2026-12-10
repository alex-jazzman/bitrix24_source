import { ajax, Cache, Text } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Popup } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';

import { Analytics } from '../analytics';
import { type ConfigContent } from '../types/content';

export class Content extends EventEmitter
{
	cache = new Cache.MemoryCache();

	constructor(options: Object)
	{
		super();

		this.setEventNamespace('BX.Intranet.InvitationWidget.Content');

		this.setOptions(options);
		this.analytics = new Analytics();
	}

	setOptions(options: Object): void
	{
		this.cache.set('options', { ...options });
	}

	getOptions(): Object
	{
		return this.cache.get('options', {});
	}

	getLayout(): HTMLElement
	{
		throw new Error('Must be implemented in a child class');
	}

	showInfoHelper(articleCode: string): void
	{
		BX.UI.InfoHelper.show(articleCode);
		this.sendAnalytics(articleCode);
	}

	sendAnalytics(code: string): void
	{
		ajax.runAction('intranet.invitationwidget.analyticsLabel', {
			data: {},
			analyticsLabel: {
				helperCode: code,
				headerPopup: 'Y'
			}
		});
	}

	getHintPopup(text: string, element: HTMLElement, type: string): Popup
	{
		return this.cache.remember(type, () => {
			return new Popup(`bx-hint-${Text.getRandom()}`, element, {
				content: text,
				ariaLabel: text,
				focusTrap: false,
				className: 'bx-invitation-warning',
				zIndex: 15000,
				angle: true,
				offsetTop: 0,
				offsetLeft: 40,
				closeIcon: false,
				autoHide: true,
				darkMode: true,
				overlay: false,
				maxWidth: 300,
				events: {
					onShow: (event) => {
						LiveAnnouncer.announce(text);
						EventEmitter.emit(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.InvitationWidget.HintPopup:show', new BaseEvent({
							data: {
								popup: event.target,
							},
						}));
						const timeout = setTimeout(() => {
							event.target.close();
						}, 4000);
						EventEmitter.subscribeOnce(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.InvitationWidget.HintPopup:close', () => {
							clearTimeout(timeout);
						});
					},
					onClose: () => {
						EventEmitter.emit(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.InvitationWidget.HintPopup:close');
					},
				},
			});
		});
	}

	showHintPopup(text: string, element: HTMLElement, type: string): void
	{
		this.getHintPopup(text, element, type).toggle();
	}

	showInvitationPlace(text: string, element: HTMLElement, type: string): void
	{
		if (this.getOptions().isInvitationAvailable)
		{
			this.showInvitationSlider(type, element);
		}
		else
		{
			this.showHintPopup(text, element, 'hint-' + type);
		}
	}

	showInvitationSlider(type: string, restoreFocus: HTMLElement): void
	{
		let link = this.getOptions().invitationLink;

		if (type === 'extranet')
		{
			link = `${link}&firstInvitationBlock=extranet`;
		}

		BX.SidePanel.Instance.open(link, {
			cacheable: false,
			allowChangeHistory: false,
			width: 1100,
			focusTrap: {
				restoreFocus,
			},
		});
	}

	getConfig(): ConfigContent
	{
		return {
			html: this.getLayout(),
		}
	}
}
