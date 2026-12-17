import { Type } from 'main.core';
import { type LimitsView, type Money, type ResetAvailability } from '../../const/types';

export const HISTORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function record(value: unknown): Record<string, unknown>
{
	return Type.isPlainObject(value)
		? value as Record<string, unknown> : {};
}

function text(value: unknown): string | null
{
	return Type.isString(value) && value.length > 0 ? value : null;
}

export function instant(value: unknown): number
{
	return Type.isString(value) && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) ? Date.parse(value) : NaN;
}

function current(value: unknown, now: number): boolean
{
	const time = instant(value);

	return time <= now && now < time + 300_000;
}

function mapDisplayTier(value: unknown, now: number): LimitsView['displayTier']
{
	const tier = record(value);
	const code = text(tier.code)?.trim();
	const actualAt = text(tier.actualAt);
	const age = now - instant(actualAt);

	return code && actualAt && age >= 0 && age < HISTORY_MAX_AGE_MS ? { code, actualAt } : null;
}

function money(value: unknown): Money | null
{
	const item = record(value);

	return item.unit === 'VIBE' && Type.isString(item.amount) && /^\d+(?:\.\d+)?$/.test(item.amount)
		? { amount: item.amount, unit: 'VIBE' } : null;
}

function link(value: unknown): string | null
{
	if (!Type.isString(value) || /[\s\\]/.test(value))
	{
		return null;
	}

	return /^(?:https:\/\/[^/]+|\/(?!\/))/.test(value) ? value : null;
}

export function mapDtoToModel(dto: unknown, now = Date.now()): LimitsView
{
	const source = record(dto);
	if (source.scope !== 'personal' && source.scope !== 'company')
	{
		throw new Error('Invalid AI limits scope');
	}
	const presentation = record(source.presentation);
	const ui = record(source.ui);
	const actions = record(source.actions);
	const links = record(source.links);
	const actualAt = text(source.actualAt);
	const receivedAt = text(source.receivedAt) ?? actualAt;
	const version = nonnegativeInteger(source.version);
	const availability = mapAvailability(source, actualAt, receivedAt, version, now);
	const blocked = source.state === 'blocked';
	const fresh = availability === 'fresh';
	const allowed = fresh && actionableState(source.state) && ui.eligible === true;
	const independentAllowed = independentState(source.state, ui);
	const billing = independentAllowed && current(presentation.billingActualAt, now);
	const balance = independentAllowed && current(presentation.balanceActualAt, now);
	const reset = allowed && current(receivedAt, now) ? mapReset(source.reset, now) : null;
	const windows = availability !== 'unavailable' && !blocked ? mapWindows(source.windows) : [];

	return {
		adminNotification: source.scope === 'company' && allowed && ui.isAdmin === false
			&& ['warning', 'exhausted'].includes(String(source.state)) && Type.isPlainObject(source.adminNotification)
			? { sent: record(source.adminNotification).sent === true,
				requestId: text(record(source.adminNotification).requestId),
				availableAt: text(record(source.adminNotification).availableAt) } : null,
		companyBilling: source.scope === 'company' && ui.eligible === true
			? mapCompanyBilling(source.companyBilling) : null,
		scope: source.scope,
		availability,
		actualAt,
		receivedAt,
		version,
		tier: fresh ? text(source.tier) : null,
		displayTier: source.scope === 'personal' && independentAllowed
			&& (source.availability === 'stale' || source.availability === 'unavailable')
			? mapDisplayTier(source.displayTier, now) : null,
		personalContext: fresh ? nullableRecord(source.personalContext) : null,
		subscription: fresh ? nullableRecord(source.subscription) : null,
		windows,
		state: fresh && ['blocked', 'normal', 'warning', 'exhausted'].includes(String(source.state))
			? String(source.state) : 'unavailable',
		recoveryAt: allowed ? text(source.recoveryAt) : null,
		recoveryWindowId: allowed ? text(source.recoveryWindowId) : null,
		reset,
		actions: mapActions(actions, allowed, billing, reset),
		links: mapLinks(links, source.scope, ui, billing, balance),
		presentation: mapPresentation(presentation, source.scope, ui, billing, balance, fresh && independentAllowed),
		ui: mapUi(ui, allowed, billing, balance),
	};
}

function mapReset(value: unknown, now: number): ResetAvailability | null
{
	const resetSource = record(value);
	const offer = record(resetSource.offer);
	const resetValid = resetSource.validUntil === null || instant(resetSource.validUntil) > now;
	const offerValid = offer.expiresAt === null || instant(offer.expiresAt) > now;
	const hasOffer = Array.isArray(offer.resetWindows) && offer.resetWindows.length > 0
		&& offer.resetWindows.every((id) => ['5h', 'day', 'week', 'month'].includes(id))
		&& Type.isString(offer.revision) && offer.revision.trim().length > 0;
	let reset: ResetAvailability | null = null;
	if (resetValid && Type.isBoolean(resetSource.available)
		&& ((resetSource.unlimited === true && resetSource.left === null)
			|| (resetSource.unlimited === false && Number.isInteger(resetSource.left) && Number(resetSource.left) >= 0))
		&& (resetSource.available ? hasOffer && offerValid && resetSource.reason === null
			: resetSource.offer === null && Type.isString(resetSource.reason)))
	{
		reset = {
			available: resetSource.available,
			reason: text(resetSource.reason),
			unlimited: resetSource.unlimited === true,
			left: resetSource.left as number | null,
			offer: resetSource.available ? {
				resetWindows: [...offer.resetWindows as string[]],
				revision: offer.revision as string,
				expiresAt: text(offer.expiresAt),
			} : null,
			activeOperationId: text(resetSource.activeOperationId),
			validUntil: text(resetSource.validUntil),
		};
	}

	return reset;
}

function mapWindows(value: unknown): LimitsView['windows']
{
	return Array.isArray(value)
		? value.map((item): LimitsView['windows'][number] => {
			const window = record(item);

			return {
				id: text(window.id) ?? '',
				status: actionableState(window.status) ? window.status : 'unavailable',
				name: text(window.name) ?? '',
				usedPercent: Type.isNumber(window.usedPercent) && Number.isFinite(window.usedPercent)
					&& window.usedPercent >= 0 ? window.usedPercent : null,
				resetAt: text(window.resetAt),
				isBlocking: window.isBlocking === true,
			};
		}).filter((window) => window.id !== '') : [];
}

function mapPresentation(
	presentation: Record<string, unknown>,
	scope: string,
	ui: Record<string, unknown>,
	billing: boolean,
	balance: boolean,
	freshQuota: boolean,
): LimitsView['presentation']
{
	return {
		proMonthlyPrice: billing ? money(presentation.proMonthlyPrice) : null,
		proLimitMultiplier: billing && Type.isNumber(presentation.proLimitMultiplier)
				&& Number.isFinite(presentation.proLimitMultiplier) && presentation.proLimitMultiplier > 0
			? presentation.proLimitMultiplier : null,
		nextChargeAt: scope === 'personal' && (freshQuota || billing) ? text(presentation.nextChargeAt) : null,
		nextChargeAmount: billing && scope === 'personal' ? money(presentation.nextChargeAmount) : null,
		previousTier: billing ? text(presentation.previousTier) : null,
		balance: balance && scope === 'company' && ui.canViewBalance === true ? money(presentation.balance) : null,
		seatsCost30Days: billing && scope === 'company' && ui.canViewBalance === true
			? money(presentation.seatsCost30Days) : null,
		billingActualAt: billing ? text(presentation.billingActualAt) : null,
		balanceActualAt: balance ? text(presentation.balanceActualAt) : null,
	};
}

function mapActions(
	actions: Record<string,
	unknown>,
	allowed: boolean,
	billing: boolean,
	reset: ResetAvailability | null,
): LimitsView['actions']
{
	return {
		reset: allowed && actions.reset === true && reset?.available === true,
		purchase: billing && actions.purchase === true,
		request: allowed && actions.request === true,
		manage: billing && actions.manage === true,
	};
}

function mapLinks(
	links: Record<string,
	unknown>,
	scope: string,
	ui: Record<string,
	unknown>,
	billing: boolean,
	balance: boolean,
): LimitsView['links']
{
	return {
		purchase: billing ? link(links.purchase) : null,
		upgrade: billing ? link(links.upgrade) : null,
		manage: billing && ui.canManage === true ? link(links.manage) : null,
		topup: balance && ui.isAdmin === true ? link(links.topup) : null,
		settings: billing && scope === 'company' && ui.canConfigure === true ? link(links.settings) : null,
	};
}

function mapUi(
	ui: Record<string,
	unknown>,
	allowed: boolean,
	billing: boolean,
	balance: boolean,
): LimitsView['ui']
{
	const onboarding = record(ui.onboarding);

	return {
		eligible: ui.eligible === true,
		isAdmin: ui.isAdmin === true,
		canPay: allowed && ui.canPay === true,
		canViewBalance: balance && ui.canViewBalance === true,
		canManage: billing && ui.canManage === true,
		canConfigure: billing && ui.canConfigure === true,
		onboarding: {
			eligible: allowed && onboarding.eligible === true,
			seen: allowed && Type.isBoolean(onboarding.seen) ? onboarding.seen : null,
		},
	};
}

function mapAvailability(source: Record<string, unknown>, actualAt: string | null, receivedAt: string | null, version: number | null, now: number): LimitsView['availability']
{
	let availability: LimitsView['availability'] = 'unavailable';
	const sourceTime = instant(actualAt);
	const age = now - sourceTime;
	if (source.availability === 'stale' && age >= 0 && age < HISTORY_MAX_AGE_MS && version !== null)
	{
		availability = 'stale';
	}

	const validSnapshot = source.scope === 'personal'
		? Number.isFinite(sourceTime) && Number.isFinite(instant(receivedAt))
		: age >= 0 && current(receivedAt, now);
	if (source.availability === 'fresh' && version !== null && validSnapshot)
	{
		availability = 'fresh';
	}

	return availability;
}

function nullableRecord(value: unknown): Record<string, unknown> | null
{
	return Type.isPlainObject(value) ? { ...value } : null;
}

function nonnegativeInteger(value: unknown): number | null
{
	return Number.isInteger(value) && Number(value) >= 0 ? Number(value) : null;
}

function actionableState(value: unknown): value is 'normal' | 'warning' | 'exhausted'
{
	return value === 'normal' || value === 'warning' || value === 'exhausted';
}

function independentState(state: unknown, ui: Record<string, unknown>): boolean
{
	return ['normal', 'warning', 'exhausted', 'unavailable'].includes(String(state)) && ui.eligible === true;
}

function mapCompanyBilling(value: unknown): LimitsView['companyBilling']
{
	const source = record(value);
	if (source.delivery !== 'cloud' && source.delivery !== 'box')
	{
		return null;
	}

	return {
		delivery: source.delivery,
		market: record(source.market),
		vibePlus: record(source.vibePlus),
		vibeBalance: record(source.vibeBalance),
	};
}
