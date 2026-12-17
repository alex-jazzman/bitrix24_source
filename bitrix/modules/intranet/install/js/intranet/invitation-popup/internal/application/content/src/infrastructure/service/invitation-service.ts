import { ajax, Type } from 'main.core';

import { AnalyticsEvent } from '../../const/analytics';
import { DEPARTMENTS_ACTION, LINK_ACTION, LINK_COMPONENT, RESTORE_ACTION, SEND_ACTION } from '../../const/actions';
import {
	type DepartmentItem,
	type DepartmentSnapshot,
	type InvitationPayload,
	type LinkCapability,
	type NormalizedDeliveryResult,
	type RestoreFiredUsersRequest,
} from '../../const/types';
import { normalizeDeliveryResult, normalizeLinkCapability } from '../../lib/normalize-result';

class InvitationService
{
	async getDepartments(departmentIds: number[]): Promise<DepartmentSnapshot>
	{
		const response = await ajax.runAction(DEPARTMENTS_ACTION, {
			data: { departmentIds },
		});

		return normalizeDepartmentSnapshot(response?.data);
	}

	async getLinkCapability(departmentIds: number[], source: string): Promise<LinkCapability>
	{
		const response = await ajax.runComponentAction(LINK_COMPONENT, LINK_ACTION, {
			mode: 'ajax',
			data: {
				departmentsId: departmentIds,
				analyticsType: 'by_link',
				source,
			},
		});

		return normalizeLinkCapability(response?.data);
	}

	async sendInvitations(
		invitations: InvitationPayload[],
		departmentIds: number[],
		source: string,
	): Promise<NormalizedDeliveryResult>
	{
		const response = await ajax.runComponentAction(LINK_COMPONENT, SEND_ACTION, {
			mode: 'ajax',
			method: 'post',
			data: {
				invitations,
				departmentIds,
				workgroupIds: [],
				tab: 'email',
				analyticsData: { section: source, source, type: 'default', event: AnalyticsEvent.InviteSubmit },
			},
		});

		return normalizeDeliveryResult(response?.data);
	}

	async restoreFiredUsers(
		request: RestoreFiredUsersRequest,
		analyticsData: { showSuccessPopup: boolean },
	): Promise<number[]>
	{
		const response = await ajax.runComponentAction(LINK_COMPONENT, RESTORE_ACTION, {
			mode: 'ajax',
			method: 'post',
			data: { ...request, analyticsData },
		});

		return normalizeRestoredUserIds(response?.data);
	}
}

export const invitationService = new InvitationService();

function normalizeRestoredUserIds(data: unknown): number[]
{
	if (!Type.isPlainObject(data))
	{
		throw new TypeError('Invalid restore users response.');
	}

	const source = data as Record<string, unknown>;
	if (
		!Type.isArray(source.restoredUserIds)
		|| !source.restoredUserIds.every((id) => {
			const isSupportedType = Type.isNumber(id) || (Type.isString(id) && /^\d+$/.test(id));

			return isSupportedType && Number.isSafeInteger(Number(id)) && Number(id) > 0;
		})
	)
	{
		throw new TypeError('Invalid restore users response.');
	}

	return source.restoredUserIds.map((id) => Number(id));
}

function normalizeDepartmentSnapshot(data: unknown): DepartmentSnapshot
{
	if (!Type.isPlainObject(data))
	{
		throw new TypeError('Invalid department response.');
	}

	const source = data as Record<string, unknown>;
	const rootDepartment = normalizeDepartmentItem(source.rootDepartment);
	const companyRootDepartment = normalizeDepartmentItem(source.companyRootDepartment);
	const departmentList = Type.isArray(source.departmentList)
		? source.departmentList
			.map((item) => normalizeDepartmentItem(item))
			.filter((item): item is DepartmentItem => item !== null)
		: []
	;

	return {
		rootDepartment,
		companyRootDepartment,
		departmentList,
	};
}

function normalizeDepartmentItem(value: unknown): DepartmentItem | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const item = value as Record<string, unknown>;
	const id = Number(item.id);
	const name = Type.isStringFilled(item.name) ? item.name : '';

	if (!Number.isInteger(id) || id <= 0 || !Type.isStringFilled(name))
	{
		return null;
	}

	return {
		id,
		name,
		accessCode: Type.isString(item.accessCode) ? item.accessCode : '',
	};
}
