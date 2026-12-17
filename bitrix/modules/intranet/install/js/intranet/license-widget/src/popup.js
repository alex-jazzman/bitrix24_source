import { Cache } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { PopupComponentsMaker } from 'ui.popupcomponentsmaker';
import { SidePanel } from 'main.sidepanel';
import { AiLimitsContent } from './contents/ai-limits-content';

import { BaasContent } from './contents/baas-content';
import { createCoworkAdminLink, createCoworkSubscriptionRow } from 'vibecodeconnector.cowork-admin';
import { ImplementationSectionContent } from './contents/implementation-section-content';
import { ConsultationContent } from './contents/consultation-content';
import { IntegratorContent } from './contents/integrator-content';
import { LicenseContent } from './contents/license-content';
import { MarketContent } from './contents/market-content';
import { PartnerContent } from './contents/partner-content';
import { PurchaseHistoryContent } from './contents/purchase-history-content';
import { TelephonyContent } from './contents/telephony-content';
import { UpdatesContent } from './contents/updates-content';
import { VibeBalanceContent } from './contents/vibe-balance-content';
import { type PopupOptions, type ConfigOptions } from './types/options';
import { isVibeBalanceVisible } from './types/vibe-balance';

export class Popup extends EventEmitter
{
	#cache = new Cache.MemoryCache();

	constructor(options: PopupOptions)
	{
		super();
		this.setOptions(options);
		this.setEventNamespace('BX.Intranet.LicenseWidget.Popup');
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

	updateImplementationSection(implementationSection: Object): void
	{
		this.setOptions({
			...this.getOptions(),
			content: {
				...this.getOptions().content,
				implementationSection,
			},
		});

		const implementationSectionContent = this.#cache.get('implementation-section-content', null);
		implementationSectionContent?.updateProgress(implementationSection);
	}

	show(): void
	{
		this.getBasePopup().show();
		this.#cache.get('ai-limits-content')?.show();
		this.#cache.get('personal-ai-limits')?.show();
		this.emit('show');
	}

	close(): void
	{
		this.getBasePopup().close();
	}

	getBasePopup(): PopupComponentsMaker
	{
		return this.#cache.remember('popup', () => {
			this.emit('init');

			const popup = new PopupComponentsMaker({
				target: this.getOptions().target,
				width: 374,
				content: this.#getContent(),
				popupLoader: this.getOptions().loader,
			});
			popup.getPopup().subscribe('onAfterClose', () => {
				this.#cache.get('ai-limits-content')?.close();
				this.#cache.get('personal-ai-limits')?.close();
				this.emit('close');
			});
			popup.getPopup().subscribe('onDestroy', () => {
				this.#cache.get('ai-limits-content')?.destroy();
				this.#cache.get('personal-ai-limits')?.destroy();
				this.emit('destroy');
			});

			return popup;
		});
	}

	#getContent(): Array<ConfigOptions>
	{
		return this.#cache.remember('content', () => {
			const content = [];

			if (this.getOptions().content.license.isAvailable)
			{
				content.push(this.#getLicenseContent().getConfig());
			}

			const rows = [];
			const company = this.#getAiLimitsContent();
			if (this.getOptions().content.market.isAvailable)
			{
				const market = this.#getMarketContent(false).getConfig();
				if (company)
				{
					rows.push({ ...market, minHeight: '48px' });
				}
				else
				{
					content.push(market);
				}
			}

			if (company)
			{
				rows.push(company.getConfig());
			}
			if (isVibeBalanceVisible(this.getOptions().content.vibeBalance))
			{
				rows.push(this.#getVibeBalanceContent().getConfig());
			}

			const cowork = this.getOptions().content.cowork;
			const personal = cowork?.personalAiLimits;
			if (personal?.scope === 'personal' && personal.ui?.eligible === true)
			{
				const limits = new AiLimitsContent({ view: personal, host: this });
				this.#cache.set('personal-ai-limits', limits);
				rows.push(createCoworkSubscriptionRow(limits.getConfig(), cowork.isAdminAvailable));
			}
			else if (cowork?.isAdminAvailable)
			{
				rows.push({ html: createCoworkAdminLink(), padding: 0 });
			}

			if (rows.length > 0)
			{
				content.push({
					html: rows.map((row) => ({ ...row, withoutBackground: true })),
					className: 'intranet-license-widget-subscription-group',
					attrs: { 'data-testid': 'license-widget-subscription-group' },
				});
			}

			if (this.getOptions().content.baas.isAvailable)
			{
				content.push(this.#getBaasContent(false).getConfig());
			}

			if (this.getOptions().content.implementationSection?.isAvailable)
			{
				content.push(this.#getImplementationSectionContent().getConfig());
			}

			if (this.getOptions().content.integrator?.isAvailable)
			{
				content.push(this.#getIntegratorContent(false).getConfig());
			}

			content.push(this.#getPurchaseHistoryContent().getConfig());

			if (this.getOptions().content.telephony.isAvailable)
			{
				content.push({
					html: [
						this.#getTelephonyContent().getConfig(),
						this.#getUpdatesContent().getConfig(),
					],
				});
			}
			else
			{
				content.push(this.#getUpdatesContent().getConfig());
			}

			if (
				this.getOptions().content.partner.isAvailable
				&& !this.getOptions().content.integrator?.isAvailable
			)
			{
				content.push(this.#getPartnerContent().getConfig());
			}

			const consultationContent = this.#getConsultationContent().getConfig();

			if (consultationContent)
			{
				content.push(consultationContent);
			}

			return content;
		});
	}

	#getAiLimitsContent(): ?AiLimitsContent
	{
		return this.#cache.remember('ai-limits-content', () => {
			const view = this.getOptions().content.aiLimits;
			if (view?.scope !== 'company' || view.ui?.eligible !== true)
			{
				return null;
			}

			return new AiLimitsContent({
				view,
				onHintVisibility: (shown, sliderOpening) => {
					this.getBasePopup().getPopup().setAutoHide(!shown && !sliderOpening && !SidePanel.Instance.isOpen());
				},
			});
		});
	}

	#getLicenseContent(): LicenseContent
	{
		return this.#cache.remember('license-content', () => {
			return new LicenseContent({
				...this.getOptions().content.license,
			});
		});
	}

	#getMarketContent(small: boolean): MarketContent
	{
		return this.#cache.remember('market-content', () => {
			return new MarketContent({
				...this.getOptions().content.market,
				isSmall: small,
			});
		});
	}

	#getVibeBalanceContent(): VibeBalanceContent
	{
		return this.#cache.remember('vibe-balance-content', () => {
			return new VibeBalanceContent(this.getOptions().content.vibeBalance);
		});
	}

	#getBaasContent(small: boolean): BaasContent
	{
		return this.#cache.remember('baas-content', () => {
			return new BaasContent({
				...this.getOptions().content.baas,
				licensePopupTarget: this.getOptions().target,
				licensePopup: this,
				isAdmin: this.getOptions().isAdmin,
				isSmall: small,
			});
		});
	}

	#getIntegratorContent(small: boolean): IntegratorContent
	{
		return this.#cache.remember('integrator-content', () => {
			return new IntegratorContent({
				...this.getOptions().content.integrator,
			});
		});
	}

	#getImplementationSectionContent(): ImplementationSectionContent
	{
		return this.#cache.remember('implementation-section-content', () => {
			return new ImplementationSectionContent({
				...this.getOptions().content.implementationSection,
			});
		});
	}

	#getPurchaseHistoryContent(): PurchaseHistoryContent
	{
		return this.#cache.remember('purchase-history-content', () => {
			return new PurchaseHistoryContent({
				...this.getOptions().content['purchase-history'],
			});
		});
	}

	#getTelephonyContent(): TelephonyContent
	{
		return this.#cache.remember('telephony-content', () => {
			return new TelephonyContent({
				...this.getOptions().content.telephony,
			});
		});
	}

	#getUpdatesContent(): UpdatesContent
	{
		return this.#cache.remember('updates-content', () => {
			return new UpdatesContent({
				...this.getOptions().content.updates,
			});
		});
	}

	#getPartnerContent(): PartnerContent
	{
		return this.#cache.remember('partner-content', () => {
			return new PartnerContent({
				...this.getOptions().content.partner,
			});
		});
	}

	#getConsultationContent(): ConsultationContent
	{
		return this.#cache.remember('consultation-content', () => {
			return new ConsultationContent({
				...this.getOptions().content.integrator,
			});
		});
	}

	setEventHandlers(): void
	{
		let openSliders = 0;
		const close = () => {
			this.close();
		};
		const keepOpenForSlider = () => {
			const popup = this.getBasePopup().getPopup();
			if (popup.isShown())
			{
				openSliders++;
				popup.setAutoHide(false);
				popup.setClosingByEsc(false);
			}
		};
		const restoreAutoHide = () => {
			if (openSliders === 0)
			{
				return;
			}
			openSliders--;
			if (openSliders === 0)
			{
				setTimeout(() => {
					if (openSliders === 0)
					{
						const popup = this.getBasePopup().getPopup();
						popup.setAutoHide(true);
						popup.setClosingByEsc(true);
					}
				}, 0);
			}
		};

		this.subscribe('init', () => {
			EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onOpenStart', keepOpenForSlider);
			EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onCloseComplete', restoreAutoHide);
			EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild', close);
		});
		this.subscribe('destroy', () => {
			EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onOpenStart', keepOpenForSlider);
			EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onCloseComplete', restoreAutoHide);
			EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild', close);
		});
	}
}
