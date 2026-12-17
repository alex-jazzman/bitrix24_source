import { Event, Loc, Runtime, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import { sendAiQuotaEvent, type AiQuotaSource } from 'vibecodeconnector.ai-quota-analytics';
import { openEmbedSlider } from 'vibecodeconnector.embed';

import './cowork-admin.css';

const COWORK_ADMIN_VIEW = 'cowork-admin';
const COWORK_ADMIN_SLIDER_ID = `vibecodeconnector-embed-${COWORK_ADMIN_VIEW}`;
const COWORK_ADMIN_QUEUE_ID = 'vibecodeconnector-cowork-admin-link';
const SLIDER_CLOSE_COMPLETE_EVENT = 'SidePanel.Slider:onCloseComplete';

export const COWORK_ADMIN_ICON_CLASS = 'vibecodeconnector-cowork-admin-icon';

type CoworkAdminEntryOptions = {
	source?: AiQuotaSource,
	onClick?: () => void,
};

type CoworkAdminLinkOptions = CoworkAdminEntryOptions & { showChevron?: boolean };

export function createCoworkAdminLink(
	{ showChevron = true, source = 'portal', onClick }: CoworkAdminLinkOptions = {},
): HTMLButtonElement
{
	const className = showChevron
		? 'vibecodeconnector-cowork-admin-link'
		: 'license-widget-item-link-text vibecodeconnector-cowork-admin-caption';
	const button = Tag.render`
		<button type="button" class="${className}" data-testid="license-widget-cowork-open">
			${Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_EMPLOYEE_SUBSCRIPTIONS')}
		</button>
	`;
	if (showChevron)
	{
		const chevron = new Icon({ icon: Outline.CHEVRON_RIGHT_S, size: 20 }).render();
		chevron.setAttribute('aria-hidden', 'true');
		button.append(chevron);
	}
	Event.bind(button, 'click', () => {
		onClick?.();
		openCoworkAdmin(source);
	});

	return button;
}

export function createCoworkSubscriptionRow(
	personal: Object,
	canManage: boolean,
	{ source, onClick }: CoworkAdminEntryOptions = {},
): Object
{
	if (!canManage)
	{
		return personal;
	}

	return {
		...personal,
		html: Tag.render`
			<div class="vibecodeconnector-ai-limits-personal-card" data-testid="license-widget-personal-subscription-group">
				${personal.html}
				${createCoworkAdminLink({ showChevron: false, source, onClick })}
			</div>
		`,
	};
}

export function openCoworkAdmin(source: AiQuotaSource = 'portal'): boolean
{
	return openEmbedSlider({
		view: COWORK_ADMIN_VIEW,
		sliderId: COWORK_ADMIN_SLIDER_ID,
		title: Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_TITLE'),
		loadErrorMessage: Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_LOAD_ERROR'),
		onOpened: () => {
			sendAiQuotaEvent({
				event: 'show',
				c_section: 'cowork_embed',
				c_sub_section: 'admin',
				source,
			});
		},
	});
}

export async function openCoworkAdminByLink(): Promise<void>
{
	if (typeof window.history?.replaceState === 'function')
	{
		const url = new URL(window.location.href);
		url.searchParams.delete('COWORK_ADMIN');
		window.history.replaceState(window.history.state, '', url);
	}

	try
	{
		const { BannerDispatcher } = await Runtime.loadExtension('ui.banner-dispatcher');
		if (!BannerDispatcher.isEnabled())
		{
			openCoworkAdmin();

			return;
		}

		BannerDispatcher.high.toQueue((onDone) => {
			let released = false;
			const release = () => {
				if (released)
				{
					return;
				}

				released = true;
				EventEmitter.unsubscribe(SLIDER_CLOSE_COMPLETE_EVENT, handleCloseComplete);
				onDone();
			};
			const handleCloseComplete = (event) => {
				const [sliderEvent] = event.getData();
				if (sliderEvent?.getSlider()?.getUrl() === COWORK_ADMIN_SLIDER_ID)
				{
					release();
				}
			};

			if (BX.SidePanel.Instance.getSlider(COWORK_ADMIN_SLIDER_ID) !== null)
			{
				release();

				return;
			}

			EventEmitter.subscribe(SLIDER_CLOSE_COMPLETE_EVENT, handleCloseComplete);
			try
			{
				if (openCoworkAdmin() === false)
				{
					release();
				}
			}
			catch
			{
				release();
			}
		}, { id: COWORK_ADMIN_QUEUE_ID, forceShowOnTop: true });
	}
	catch (error)
	{
		console.error(error);
	}
}
