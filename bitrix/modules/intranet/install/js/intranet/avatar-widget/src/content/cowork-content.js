import { Dom, Event, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button } from 'ui.buttons';

import { DesktopApi } from 'im.v2.lib.desktop-api';

import { Analytics } from '../analytics';
import { HeaderSubsectionContent } from './header-subsection-content';

export class CoworkContent extends HeaderSubsectionContent
{
	getLayout()
	{
		return this.cache.remember('coworkLayout', () => {
			const layout = super.getLayout();
			Dom.addClass(layout, 'intranet-avatar-widget-cowork');

			return layout;
		});
	}

	getContentWrapper()
	{
		return this.cache.remember('content', () => {
			return Tag.render`
				<div class="intranet-avatar-widget-cowork__content">
					<p class="intranet-avatar-widget-cowork__introduction">
						${Loc.getMessage('INTRANET_AVATAR_WIDGET_COWORK_DESCRIPTION')}
					</p>
					<div class="intranet-avatar-widget-cowork__actions">
						${this.#getAction(
							'LOGIN',
							this.getOptions().loginUrl,
							AirButtonStyle.OUTLINE,
							Analytics.EVENT_CLICK_COWORK_LOGIN,
						)}
						${this.#getAction(
							'DOWNLOAD',
							this.getOptions().downloadUrl,
							AirButtonStyle.FILLED,
							Analytics.EVENT_CLICK_COWORK_DOWNLOAD,
						)}
					</div>
				</div>
			`;
		});
	}

	#getAction(action, url, style, analyticsEvent)
	{
		const button = new Button({
			text: Loc.getMessage(`INTRANET_AVATAR_WIDGET_COWORK_${action}`),
			link: url,
			size: Button.Size.MEDIUM,
			style,
			useAirDesign: true,
			noCaps: true,
		}).render();
		Dom.addClass(button, 'intranet-avatar-widget-cowork__button');
		Dom.attr(button, { target: '_blank', rel: 'noopener noreferrer' });
		Event.bind(button, 'click', (event) => {
			Analytics.send(analyticsEvent);
			if (DesktopApi.isDesktop())
			{
				event.preventDefault();
				DesktopApi.openInBrowser(new URL(url, location.origin).href);
			}
		});

		return Tag.render`
			<div class="intranet-avatar-widget-cowork__action">
				<div class="intranet-avatar-widget-cowork__description">
					${Loc.getMessage(`INTRANET_AVATAR_WIDGET_COWORK_${action}_DESCRIPTION`)}
				</div>
				${button}
			</div>
		`;
	}

	getId()
	{
		return 'cowork';
	}
}
