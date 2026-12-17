import { Cache, Loc, Page, Runtime, Tag, Type } from 'main.core';
import { Popup } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { type StepActionModel, type StepModel } from '../../model/implementation-section/types';
import { TextSm } from '../typography';

import './step-cell.css';

type DesktopDownloadExtension = {
	DesktopDownload: new () => {
		handleDownloadClick: (target: HTMLElement) => void,
	},
};

type InfoHelperExtension = {
	FeaturePromoter: new (options: { code: string }) => { show: () => void },
};

type ShortQrAuthExtension = {
	ShortQrAuth: new (options: {
		intent: string,
		small: boolean,
		stub: boolean,
	}) => {
		render: () => HTMLElement,
	},
};

const mobileAuthPopupCache = new Cache.MemoryCache();
let mobileAuthPopupTarget: HTMLElement | null = null;

export const StepCell = {
	name: 'IntranetImplementationSectionStepCell',
	components: {
		BIcon,
		TextSm,
	},
	props: {
		step: {
			type: Object,
			required: true,
		},
		parentDisabled: {
			type: Boolean,
			default: false,
		},
		isReadOnly: { type: Boolean, default: false },
	},
	setup(): Object
	{
		return {
			Outline,
		};
	},
	beforeUnmount(this: { $el: HTMLElement }): void
	{
		const element = this.$el;
		const popup = mobileAuthPopupCache.get('popup') as Promise<Popup> | undefined;
		if (popup && element instanceof HTMLElement && element.contains(mobileAuthPopupTarget))
		{
			void popup.then((instance: Popup) => {
				if (element.contains(mobileAuthPopupTarget))
				{
					instance.close();
					mobileAuthPopupTarget = null;
				}
			});
		}
	},
	computed: {
		isDisabled(): boolean
		{
			return this.parentDisabled || this.step.disabled || this.step.status === 'disabled';
		},
		isDone(): boolean
		{
			return this.step.status === 'done';
		},
		isActionAvailable(): boolean
		{
			return !this.isReadOnly && Boolean(this.step.action) && !this.isDone && !this.isDisabled;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	methods: {
		handleAction(event: Event): void
		{
			if (!this.isActionAvailable)
			{
				return;
			}

			const action: StepActionModel | null = this.step.action;
			if (!action)
			{
				return;
			}

			switch (action.type)
			{
				case 'mobileAuth':
					void this.openMobileAuthPopup(event.currentTarget);
					break;

				case 'desktopDownload':
					{
						const target = event.currentTarget;
						if (target instanceof HTMLElement)
						{
							void (Runtime.loadExtension('intranet.desktop-download') as unknown as Promise<DesktopDownloadExtension>)
								.then(({ DesktopDownload }) => {
									(new DesktopDownload()).handleDownloadClick(target);
								});
						}
					}
					break;

				case 'slider':
					if (Type.isStringFilled(action.url) && this.isLocalUrl(action.url))
					{
						SidePanel.Instance.open(action.url);
					}
					break;

				case 'featurePromoter':
					if (Type.isStringFilled(action.code))
					{
						void (Runtime.loadExtension('ui.info-helper') as unknown as Promise<InfoHelperExtension>)
							.then(({ FeaturePromoter }) => {
								new FeaturePromoter({ code: action.code }).show();
							});
					}
					break;

				case 'helpdesk':
					if (Type.isStringFilled(action.code))
					{
						const helper = (window.top as Window & {
							BX?: { Helper?: { show: (query: string) => void } },
						}).BX?.Helper;
						helper?.show(`redirect=detail&code=${action.code}`);
					}
					break;

				default:
					if (Type.isStringFilled(action.url))
					{
						Page.redirect(action.url);
					}
			}
		},
		isLocalUrl(url: string): boolean
		{
			try
			{
				return new URL(url, window.location.origin).origin === window.location.origin;
			}
			catch
			{
				return false;
			}
		},
		async openMobileAuthPopup(targetNode: EventTarget | null): Promise<void>
		{
			if (!(targetNode instanceof HTMLElement))
			{
				return;
			}

			mobileAuthPopupTarget = targetNode;
			const popup = await mobileAuthPopupCache.remember('popup', async () => {
				const { ShortQrAuth } = await Runtime.loadExtension(
					'ui.short-qr-auth',
				) as unknown as ShortQrAuthExtension;
				const qrAuth = new ShortQrAuth({ intent: 'profile', small: false, stub: false });

				return new Popup({
					bindElement: targetNode,
					titleBar: Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_MOBILE_AUTH_TITLE') ?? '',
					content: Tag.render`
						<div class="intranet-implementation-section-step-cell__mobile-auth-content">
							${qrAuth.render()}
							<div class="intranet-implementation-section-step-cell__mobile-auth-warning">
								${Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_MOBILE_AUTH_WARNING')}
							</div>
						</div>
					`,
					contentPadding: 4,
					contentColor: 'white',
					cacheable: true,
					autoHide: true,
					closeByEsc: true,
					closeIcon: true,
					width: 420,
				});
			});

			popup.setBindElement(targetNode);
			popup.show();
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<div
				class="intranet-implementation-section-step-cell"
				:class="{ '--done': isDone, '--disabled': isDisabled, '--clickable': isActionAvailable }"
				:role="isActionAvailable ? 'button' : null"
				:tabindex="isActionAvailable ? 0 : null"
				:data-testid="'razdel-vnedreniya-step-' + step.code"
				@click="handleAction"
				@keydown.enter="handleAction"
				@keydown.space.prevent="handleAction"
			>
				<div
					class="intranet-implementation-section-step-cell__status"
					aria-hidden="true"
					:data-testid="'razdel-vnedreniya-step-' + step.code + '-status'"
				>
					<BIcon
						v-if="isDone"
						:name="Outline.CHECK_L"
						:size="18"
						color="var(--ui-color-accent-main-success)"
					/>
					<div
						v-else
						class="intranet-implementation-section-step-cell__status-dot"
					></div>
				</div>
			<TextSm
				class="intranet-implementation-section-step-cell__title"
				tag="div"
				wrap="break-words"
			>
				{{ step.title }}
			</TextSm>
		</div>
	`,
};
