import { BaseTariffPlanWindowProps } from '../tariff-plan-checkout/types';

export type TariffSelection =
	| 'first-compatible-if-restricted'
	| 'first-compatible'
	| 'next-compatible'
	| 'current-or-first-compatible';

export type PurchaseAction = 'buy' | 'upgrade' | 'renew';

export type TariffPlanTableProps = BaseTariffPlanWindowProps & {
	tariffSelection?: TariffSelection | null,
	purchaseAction?: PurchaseAction | null,
	tariffFocus?: 'upsell' | null,
};

export type TariffPlanTableOptions = {
	parentWidget?: LayoutWidget,
	tariffSelection?: TariffSelection | null,
	purchaseAction?: PurchaseAction | null,
	tariffFocus?: 'upsell' | null,
};
