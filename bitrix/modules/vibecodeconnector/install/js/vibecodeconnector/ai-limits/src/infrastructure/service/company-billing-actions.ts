import { ajax, Page, Reflection, Runtime } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { FeaturePromotersRegistry } from 'ui.info-helper';

export type SubscriptionAction = {
	kind: 'url' | 'slider' | 'promoter' | 'demo' | 'vibeTrial';
	target: string;
	params?: Record<string, unknown>;
};

export class CompanyBillingActions
{
	showHelp(code: string): void
	{
		FeaturePromotersRegistry.getPromoter({ code }).show();
	}

	async subscription(action: SubscriptionAction): Promise<void>
	{
		switch (action.kind)
		{
			case 'slider':
				SidePanel.Instance.open(action.target, { ...action.params, allowChangeHistory: false });
				break;
			case 'promoter':
				this.showHelp(action.target);
				break;
			case 'demo':
				await Runtime.loadExtension('marketplace');
				Reflection.getClass('BX.rest.Marketplace.openDemoSubscription')?.call(
					Reflection.getClass('BX.rest.Marketplace'), () => {
						Page.getRootWindow().location.href = '/settings/license.php?subscription_trial=Y';
				});
				break;
			case 'vibeTrial':
				await ajax.runAction('bitrix24.license.demolicense.activateVibePlus');
				Page.getRootWindow().location.reload();
				break;
			default:
				break;
		}
	}

	async refreshBalance(): Promise<{ balance: string; lastFetchedAt: number; balanceAlert: string }>
	{
		const response = await ajax.runAction('vibecodeconnector.VibeBalance.refresh');

		return response.data;
	}

	async requestTopUp(): Promise<void>
	{
		await ajax.runAction('vibecodeconnector.VibeBalance.requestTopUp', { data: {} });
	}
}
