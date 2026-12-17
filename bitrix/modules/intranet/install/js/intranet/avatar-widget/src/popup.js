import { Cache, Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import { PopupComponentsMaker } from 'ui.popupcomponentsmaker';

import { Analytics } from './analytics';
import { AnnualSummaryContent } from './content/annual-summary-content';
import { ApplicationContent } from './content/application-content';
import { CoworkContent } from './content/cowork-content';
import { ExtranetSecondaryContent } from './content/extranet-secondary-content';
import { FooterContent } from './content/footer-content';
import { MainContent } from './content/main-content';
import { MobileAuthContent } from './content/mobile-auth-content';
import { SecondaryContent } from './content/secondary-content';
import type { ConfigOptions, PopupOptions, ShowOptions } from './types';

const RESTORE_FOCUS_ATTEMPTS = 20;
const RESTORE_FOCUS_DELAY = 50;

export class Popup extends EventEmitter
{
	#cache = new Cache.MemoryCache();
	#popupsShowAfterBasePopup: Array<Popup> = [];
	#subsectionFocusTarget: ?HTMLElement = null;

	constructor(options: PopupOptions)
	{
		super();
		this.setOptions(options);
		this.setEventNamespace('BX.Intranet.AvatarWidget.Popup');
		this.setEventHandlers();
	}

	setOptions(options: PopupOptions): void
	{
		this.#cache.set('options', options);
	}

	getOptions(): PopupOptions
	{
		return this.#cache.get('options', {});
	}

	show({ focusFirst = false }: ShowOptions = {}): void
	{
		const popup = this.getBasePopup();
		const isShown = popup.isShown();

		if (isShown)
		{
			this.emit('show');
			if (focusFirst && !this.focusFirst())
			{
				popup.getPopup().subscribeOnce('onAfterShow', () => this.focusFirst());
			}

			return;
		}

		if (focusFirst && !isShown)
		{
			popup.getPopup().subscribeOnce('onAfterShow', () => this.focusFirst());
		}

		popup.show();

		this.emit('show');
		Analytics.send(Analytics.EVENT_OPEN_WIDGET);
	}

	focusFirst(): ?HTMLElement
	{
		return FocusNavigator.focusContainer(this.getBasePopup().getPopup().getPopupContainer(), {
			preventScroll: true,
		});
	}

	close(): void
	{
		this.getBasePopup().close();
	}

	getBasePopup(): PopupComponentsMaker
	{
		return this.#cache.remember('popup', () => {
			this.emit('beforeInit');

			const popup = new PopupComponentsMaker({
				target: this.getOptions().target,
				width: 390,
				content: this.#getContent(),
				popupLoader: this.getOptions().loader,
				padding: 0,
				offsetTop: -50,
				offsetLeft: 0,
			});
			popup.getPopup().setFixed(true);
			const setOverlay = () => {
				if (BX.SidePanel.Instance.isOpen())
				{
					popup.getPopup().setOverlay({
						backgroundColor: 'transparent',
					});
					popup.getPopup().showOverlay();
				}
			};
			popup.getPopup().subscribe('onClose', () => {
				this.#popupsShowAfterBasePopup = [];
				popup.getPopup().setAutoHide(true);
				popup.getPopup().setClosingByEsc(true);
				Dom.attr(popup.getPopup().getPopupContainer(), 'inert', null);
				Dom.style(popup.getPopup().getPopupContainer(), 'visibility', null);
				popup.getPopup().removeOverlay();
			});
			popup.getPopup().subscribe('onDestroy', () => {
				this.#cache.get('mainContent')?.destroy();
				this.#cache.delete('mainContent');
				this.emit('destroy');
			});
			popup.getPopup().subscribe('onAfterClose', () => {
				this.emit('close');
				popup.getPopup().setContent(this.#cache.get('contentWrapper') ?? popup.getContentWrapper());
			});
			popup.getPopup().subscribe('onBeforeShow', setOverlay);
			if (this.getOptions().content.promo)
			{
				const refreshArtwork = () => this.#getAnnualSummaryContent().onProfileShow();
				popup.getPopup().subscribe('onBeforeShow', refreshArtwork);
				if (popup.isShown())
				{
					refreshArtwork();
				}
			}
			this.#cache.set('popup', popup);
			this.#cache.set('contentWrapper', popup.getContentWrapper());

			this.emit('afterInit');

			return popup;
		});
	}

	#getContent(): Array<ConfigOptions>
	{
		return this.#cache.remember('content', () => {
			const content = [
				this.#getMainContent().getConfig(),
			];

			if (this.getOptions().content.promo)
			{
				content.push(this.#getAnnualSummaryContent().getConfig());
			}

			content.push(this.#getApplicationContent().getConfig());

			if (this.getOptions().content.extranetSecondary)
			{
				content.push(this.#getExtranetSecondaryContent().getConfig());
			}

			if (this.getOptions().content.secondary)
			{
				content.push(this.#getSecondaryContent().getConfig());
			}

			content.push(this.#getFooterContent().getConfig());

			return content;
		});
	}

	#getAnnualSummaryContent(): MobileAuthContent
	{
		return this.#cache.remember('annualSummaryContent', () => {
			return new AnnualSummaryContent({
				...this.getOptions().content.promo.tools.annualSummary,
			});
		});
	}

	#getMainContent(): MainContent
	{
		return this.#cache.remember('mainContent', () => {
			return new MainContent({
				...this.getOptions().content.main,
			});
		});
	}

	#getSecondaryContent(): SecondaryContent
	{
		return this.#cache.remember('secondaryContent', () => {
			return new SecondaryContent({
				...this.getOptions().content.secondary,
			});
		});
	}

	#getApplicationContent(): ApplicationContent
	{
		return this.#cache.remember('applicationContent', () => {
			return new ApplicationContent({
				...this.getOptions().content.application,
			});
		});
	}

	#getFooterContent(): FooterContent
	{
		return this.#cache.remember('footerContent', () => {
			return new FooterContent({
				...this.getOptions().content.footer,
			});
		});
	}

	#getMobileAuthContent(): MobileAuthContent
	{
		return this.#cache.remember('mobileAuthContent', () => {
			return new MobileAuthContent({
				...this.getOptions().content.mobileAuth.tools.fastMobileAuth,
			});
		});
	}

	#getFastMobileAuthSubsection(): HTMLElement
	{
		return this.#cache.remember('fastMobileAuthSubsection', () => {
			return (new PopupComponentsMaker(
				{ content: [this.#getMobileAuthContent().getConfig()] },
			)).getContentWrapper();
		});
	}

	#getExtranetSecondaryContent(): ExtranetSecondaryContent
	{
		return this.#cache.remember('extranetSecondaryContent', () => {
			return new ExtranetSecondaryContent({
				...this.getOptions().content.extranetSecondary,
			});
		});
	}

	setEventHandlers(): void
	{
		this.subscribe('beforeInit', () => {
			EventEmitter.subscribe('BX.Intranet.AvatarWidget.Popup:makeWithHint', () => {
				this.subscribe('afterInit', () => {
					BX.UI.Hint.init(this.getBasePopup().getPopup().getPopupContainer());
				});
			});
			this.subscribe('afterInit', () => {
				this.#setAutoHideEventHandlers();
				this.#setSubsectionEventHandlers();
				this.#setSliderEventHandlers();

				const close = () => {
					this.close();
				};

				EventEmitter.subscribe('BX.Intranet.AvatarWidget.Popup:openChild', close);
			});
		});
	}

	#setSliderEventHandlers(): void
	{
		EventEmitter.subscribe('BX.Intranet.AvatarWidget.Popup:hideForSlider', () => this.#hideForSlider());

		EventEmitter.subscribe('BX.Intranet.AvatarWidget.Popup:restoreAfterSlider', (event) => {
			const focusTarget = event.getData()?.focusTarget ?? null;
			this.#restoreAfterSlider(focusTarget);
		});

		EventEmitter.subscribe('SidePanel.Slider:onOpenStart', (event) => {
			const popup = this.getBasePopup().getPopup();
			const popupContainer = popup.getPopupContainer();
			if (!popup.isShown() || popupContainer.hasAttribute('inert'))
			{
				return;
			}

			const slider = event.getData()?.[0]?.getSlider?.();
			const focusTarget = this.#getSliderFocusTarget();
			if (!slider || !focusTarget)
			{
				return;
			}

			this.#hideForSlider();
			slider.getFocusTrap().setRestoreFocus(() => focusTarget);
			EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onBeforeCloseComplete', () => {
				this.#restoreAfterSlider(focusTarget);
			});
		});
	}

	#hideForSlider(): void
	{
		const popup = this.getBasePopup().getPopup();
		if (!popup.isShown())
		{
			return;
		}

		popup.setAutoHide(false);
		popup.setClosingByEsc(false);
		Dom.attr(popup.getPopupContainer(), 'inert', 'true');
		Dom.style(popup.getPopupContainer(), 'visibility', 'hidden');
	}

	#restoreAfterSlider(focusTarget: ?HTMLElement): void
	{
		const popup = this.getBasePopup().getPopup();
		const finishRestore = () => {
			popup.setAutoHide(true);
			popup.setClosingByEsc(true);
		};

		const restoreFocus = (attempt = 0) => {
			if (!popup.isShown() || !focusTarget)
			{
				finishRestore();

				return;
			}

			if (!focusTarget.isConnected)
			{
				this.focusFirst();
				finishRestore();

				return;
			}

			if (InteractivityChecker.isFocusable(focusTarget))
			{
				FocusNavigator.restoreFocus(focusTarget);
				finishRestore();

				return;
			}

			if (attempt < RESTORE_FOCUS_ATTEMPTS)
			{
				setTimeout(() => restoreFocus(attempt + 1), RESTORE_FOCUS_DELAY);

				return;
			}

			this.focusFirst();
			finishRestore();
		};

		Dom.attr(popup.getPopupContainer(), 'inert', null);
		Dom.style(popup.getPopupContainer(), 'visibility', null);
		if (this.#popupsShowAfterBasePopup.length === 0)
		{
			Dom.style(popup.getPopupContainer(), 'overflow-y', 'auto');
			EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:enabledAutoHide');
		}

		setTimeout(restoreFocus, 0);
	}

	#getSliderFocusTarget(): ?HTMLElement
	{
		const popupContainer = this.getBasePopup().getPopup().getPopupContainer();
		const activeElement = document.activeElement;
		if (activeElement instanceof HTMLElement && popupContainer.contains(activeElement))
		{
			return activeElement;
		}

		const childPopup = [...this.#popupsShowAfterBasePopup]
			.reverse()
			.find((popup) => popup.getPopupContainer().contains(activeElement))
		;
		const bindElement = childPopup?.getBindElement?.();

		return bindElement instanceof HTMLElement && popupContainer.contains(bindElement) ? bindElement : null;
	}

	#setAutoHideEventHandlers(): void
	{
		EventEmitter.subscribe('BX.Main.Popup:onShow', (event) => {
			if (!this.getBasePopup().getPopup().isShown())
			{
				return;
			}

			Dom.style(this.getBasePopup().getPopup().getPopupContainer(), 'overflow-y', 'hidden');

			const popup = event.getTarget();

			if (popup && popup.getId() === this.getBasePopup().getPopup().getId())
			{
				this.getBasePopup().getPopup().setAutoHide(true);
				EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:enabledAutoHide');
			}
			else
			{
				this.getBasePopup().getPopup().setAutoHide(false);
				EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:disabledAutoHide');

				if (!this.#popupsShowAfterBasePopup.includes(popup))
				{
					this.#popupsShowAfterBasePopup.push(popup);
				}

				const handler = () => {
					this.#popupsShowAfterBasePopup = this.#popupsShowAfterBasePopup.filter((item) => item !== popup);

					if (
						this.#popupsShowAfterBasePopup.length === 0
						&& !this.getBasePopup().getPopup().getPopupContainer().hasAttribute('inert')
					)
					{
						this.getBasePopup().getPopup().setAutoHide(true);
						Dom.style(this.getBasePopup().getPopup().getPopupContainer(), 'overflow-y', 'auto');
						EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:enabledAutoHide');
					}
				};

				popup.subscribeOnce('onClose', handler);
				popup.subscribeOnce('onDestroy', handler);
			}
		});
	}

	#setSubsectionEventHandlers(): void
	{
		EventEmitter.subscribe('BX.Intranet.AvatarWidget.Cowork:open', (event) => {
			const { focusTarget, options } = event.getData();
			const popup = this.getBasePopup().getPopup();
			const subsection = this.#cache.remember('coworkSubsection', () => {
				return new PopupComponentsMaker({ content: [new CoworkContent(options).getConfig()] })
					.getContentWrapper();
			});
			this.#subsectionFocusTarget = focusTarget;
			FocusNavigator.focusContainer(popup.getPopupContainer());
			popup.setContent(subsection);
			FocusNavigator.focusBySelector(subsection, '.intranet-avatar-widget-item-subsection__header button');
		});
		const openFastMobileAuthSubsection = (focusTarget: ?HTMLElement = null) => {
			const popup = this.getBasePopup().getPopup();
			const subsection = this.#getFastMobileAuthSubsection();
			this.#subsectionFocusTarget = focusTarget;

			FocusNavigator.focusContainer(popup.getPopupContainer());
			popup.setContent(subsection);
			FocusNavigator.focusBySelector(
				subsection,
				'.intranet-avatar-widget-item-subsection__header button',
			);
		};
		EventEmitter.subscribe('BX.Intranet.AvatarWidget.FastMobileAuthTool:onClick', (event) => {
			openFastMobileAuthSubsection(event.getData()?.focusTarget);
		});
		EventEmitter.subscribe('BX.Intranet.AvatarWidget.ApplicationInstallerTool:onClick', (event) => {
			openFastMobileAuthSubsection(event.getData()?.focusTarget);
		});
		EventEmitter.subscribe('BX.Intranet.AvatarWidget.Subsection:back', () => {
			const popup = this.getBasePopup().getPopup();
			const contentWrapper = this.getBasePopup().getContentWrapper();
			FocusNavigator.focusContainer(popup.getPopupContainer());
			popup.setContent(contentWrapper);

			if (this.#subsectionFocusTarget?.isConnected)
			{
				FocusNavigator.restoreFocus(this.#subsectionFocusTarget);
			}
			else
			{
				FocusNavigator.focusFirst(contentWrapper);
			}

			this.#subsectionFocusTarget = null;
		});
	}
}
