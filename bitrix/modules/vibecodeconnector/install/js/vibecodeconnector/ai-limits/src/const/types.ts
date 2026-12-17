export type Scope = 'personal' | 'company';
export type Availability = 'fresh' | 'unavailable' | 'stale';
export type CompanyWindowId = 'day' | 'week' | 'month';
export type CompanyUsage = {
	windowId: CompanyWindowId;
	availability: Availability;
	actualAt: string | null;
	totalUsedPercent: number | null;
	groups: { id: string; usedPercent: number; title: string }[];
	refreshStatus?: 'success' | 'error';
};
export type CompanyUsageState = {
	status: 'idle' | 'loading' | 'ready' | 'error';
	refreshing?: boolean;
	selectedWindow: CompanyWindowId | null;
	usage: CompanyUsage | null;
};
export type WindowStatus = 'normal' | 'warning' | 'exhausted' | 'unavailable';
export type Money = { amount: string; unit: 'VIBE' };
export type ResetAvailability = {
	available: boolean; reason: string | null;
	unlimited: boolean; left: number | null;
	offer: { resetWindows: string[]; expiresAt: string | null; revision: string } | null;
	activeOperationId: string | null; validUntil: string | null;
};
export type CompanySubscription = {
	isAvailable?: boolean; title?: string; region?: string; isTrialActive?: boolean;
	isPaid?: boolean; isDemo?: boolean; isDemoUsed?: boolean; isExpired?: boolean;
	isAlmostExpired?: boolean;
	isAdmin?: boolean; isAutoPay?: boolean; isLicenseNeverPayed?: boolean; canBuy?: boolean;
	isSubscriptionBought?: boolean; autoPayTitle?: string; landingBuyCode?: string; buyPath?: string;
	tillMessage?: string; daysLeftMessage?: string;
	messages?: { remainder?: string }; description?: { landingCode?: string };
	button?: { text: string; link: string };
	cta?: string; ctaTarget?: string;
	subscriptionAction?: { type: string; openMode: string; url: string; params?: Record<string, unknown> };
};
export type CompanyBalance = {
	isAvailable?: boolean; balanceState?: string; balance?: string | null; balanceAlert?: string;
	lastFetchedAt?: number; purchaseUrl?: string; dashboardUrl?: string;
	action?: 'purchase' | 'request' | 'requested' | 'none';
};
export type CompanyBilling = {
	delivery: 'cloud' | 'box';
	market: CompanySubscription;
	vibePlus: CompanySubscription;
	vibeBalance: CompanyBalance;
};
export type LimitsView = {
	adminNotification?: { sent: boolean; requestId: string | null; availableAt: string | null } | null;
	companyBilling?: CompanyBilling | null;
	scope: Scope; availability: Availability; actualAt: string | null; receivedAt: string | null; version: number | null;
	tier: string | null; personalContext: Record<string, unknown> | null; subscription: Record<string, unknown> | null;
	displayTier?: { code: string; actualAt: string } | null;
	windows: {
		id: string; name: string; status: WindowStatus;
		usedPercent: number | null; resetAt: string | null; isBlocking: boolean;
	}[];
	state: string; recoveryAt: string | null; recoveryWindowId: string | null; reset: ResetAvailability | null;
	actions: { reset: boolean; purchase: boolean; request: boolean; manage: boolean };
	links: { purchase: string | null; upgrade: string | null; manage: string | null;
	topup: string | null; settings: string | null };
	presentation: { proMonthlyPrice: Money | null; proLimitMultiplier: number | null;
	nextChargeAt: string | null; nextChargeAmount: Money | null; previousTier: string | null;
	balance: Money | null; seatsCost30Days: Money | null; billingActualAt: string | null;
	balanceActualAt: string | null };
	ui: { eligible: boolean; isAdmin: boolean; canPay: boolean; canViewBalance: boolean;
	canManage: boolean; canConfigure: boolean; onboarding: { eligible: boolean; seen: boolean | null } };
};
export type ResetWindow = '5h' | 'day' | 'week' | 'month';
export type ResetOffer = {
	resetWindows: ResetWindow[]; revision: string; expiresAt: string | null; validUntil: string | null;
};
export type ResetBody = {
	requestId: string; expectedWindows: ResetWindow[]; expectedRevision: string; requestPortalKey?: string;
};
export type OperationSelector = { operationId: string; requestId?: never; requestPortalKey?: never }
	| { requestId: string; requestPortalKey?: string; operationId?: never };
export type Operation = {
	operationId: string; requestId: string | null; kind: 'COMPANY' | 'PERSONAL';
	state: 'PROCESSING' | 'APPLIED' | 'REJECTED'; decisionReason: string | null;
	expectedWindows: ResetWindow[]; acceptedAt: string | null; completedAt: string | null;
	activeOperationId: string | null; pollAfterMs: number | null;
	delivery: { state: 'NOT_REQUIRED' | 'QUEUED' | 'PUBLISHED' | 'UNKNOWN' };
};
export type ResetResult = { operation: Operation; reset: ResetAvailability };
export type ResetOutcome = ({ kind: 'operation' } & ResetResult)
	| { kind: 'unresolved' } | { kind: 'unavailable'; reason?: 'result-unavailable' };

export type ResetConfirmationOutcome = ResetOutcome | { kind: 'cancelled' };
