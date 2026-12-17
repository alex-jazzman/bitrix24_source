import { type Scope, type LimitsView } from '../const/types';
import { mapDtoToModel } from '../infrastructure/service/mappers';
import { BillingReturn } from '../infrastructure/service/billing-return';

export type BillingLink = 'purchase' | 'upgrade' | 'manage' | 'topup' | 'settings';

export function billingLink(link: BillingLink, view: LimitsView | null): string | null
{
	if (!view || !['personal', 'company'].includes(view.scope)
		|| !['purchase', 'upgrade', 'manage', 'topup', 'settings'].includes(link))
	{
		return null;
	}
	const current = mapDtoToModel(view);
	if (!current.ui.eligible || current.state === 'blocked'
		|| (current.scope === 'personal' && current.availability !== 'fresh'))
	{
		return null;
	}

	if (current.scope === 'company' && !current.ui.isAdmin)
	{
		return null;
	}

	return projectedBillingLink(link, current);
}

function projectedBillingLink(link: BillingLink, current: LimitsView): string | null
{
	if (link === 'settings')
	{
		return current.scope === 'company' && current.ui.canConfigure ? current.links.settings : null;
	}

	if (link === 'topup')
	{
		return current.scope === 'company' && current.ui.isAdmin ? current.links.topup : null;
	}

	if (link === 'manage')
	{
		return current.actions.manage && current.ui.canManage ? current.links.manage : null;
	}

	return current.actions.purchase && current.ui.canPay ? current.links[link] : null;
}

export class OpenBilling
{
	#return = new BillingReturn();

	constructor(private read: (scope: Scope) => Promise<void>)
	{}

	async open(link: BillingLink, view: LimitsView): Promise<boolean>
	{
		const url = billingLink(link, view);

		return url !== null && this.#return.open(url, () => this.read(view.scope));
	}

	dispose(): void
	{
		this.#return.dispose();
	}
}
