import { Type } from 'main.core';

import {
	type DepartmentSnapshot,
	type InvitationError,
	type InvitationSendOutcome,
	type LinkCapability,
	type RestoreFiredUsersRequest,
} from '../../const/types';
import { type PopupAnalyticsContext } from '../../const/analytics';
import { trackPopupAction } from '../../infrastructure/analytics/analytics';
import { invitationService } from '../../infrastructure/service/invitation-service';
import { COMMON_ERROR_PHRASE, getInvitationErrorPhrase, normalizeErrorMessage } from '../../lib/message';
import { mapContactErrors, type PreparedContact } from '../prepare-contacts/prepare-contacts';
import { type InvitationOperationContext, type InvitationResult } from './types';

const REJECTED_ERROR_CODES = new Set([
	'EMAIL_EXIST_ERROR',
	'PHONE_EXIST_ERROR',
	'EMAIL_INVALID_ERROR',
	'PHONE_INVALID_ERROR',
]);

export class InvitationWorkflow
{
	static getDepartments(departmentIds: number[]): Promise<DepartmentSnapshot>
	{
		return invitationService.getDepartments(departmentIds);
	}

	static getLinkCapability(departmentIds: number[], source: string): Promise<LinkCapability>
	{
		return invitationService.getLinkCapability(departmentIds, source);
	}

	static async sendInvitations(
		contacts: PreparedContact[],
		context: InvitationOperationContext,
	): Promise<InvitationResult>
	{
		let outcome: InvitationSendOutcome | null = null;
		try
		{
			outcome = {
				...await invitationService.sendInvitations(
					contacts.map(({ payload }) => payload),
					context.departmentIds,
					context.source,
				),
				errors: [],
			};
		}
		catch (error)
		{
			const errors = getInvitationErrors(error);
			outcome = {
				status: isRejected(errors) ? 'rejected' : 'unknown',
				invitedUserIds: [],
				firedUserList: [],
				isRestoreUsersAccessAvailable: false,
				errors,
			};
		}

		return this.prepareResult(outcome, context, contacts);
	}

	static prepareResult(
		outcome: InvitationSendOutcome,
		context: InvitationOperationContext,
		contacts: PreparedContact[] = [],
	): InvitationResult
	{
		const isFailure = outcome.status === 'rejected' || outcome.status === 'unknown';
		const contactErrors = isFailure ? mapContactErrors(outcome.errors, contacts) : [];
		const firstInvalidContact = contacts.find((contact) => {
			return contactErrors.some((error) => error.clientId === contact.clientId);
		});
		const globalError = isFailure && contactErrors.length === 0
			? prepareGlobalError(outcome.errors, outcome.status === 'unknown')
			: { resultPhrase: null, resultMessage: null }
		;

		return {
			completion: {
				openingId: context.openingId,
				operationId: context.operationId,
				variant: context.variant,
				source: context.source,
				status: outcome.status,
				invitedUserIds: outcome.status === 'success' ? outcome.invitedUserIds : [],
			},
			contactErrors,
			firstInvalidClientId: firstInvalidContact?.clientId ?? null,
			...globalError,
			shouldClearContacts: !isFailure && contacts.length > 0,
			shouldFinish: outcome.status === 'success',
			restore: !isFailure && outcome.firedUserList.length > 0 ? {
				userList: outcome.firedUserList,
				isRestoreUsersAccessAvailable: outcome.isRestoreUsersAccessAvailable,
				departmentIds: context.departmentIds,
				workgroupIds: [],
			} : null,
		};
	}

	static restoreFiredUsers(
		request: RestoreFiredUsersRequest,
		analyticsData: { showSuccessPopup: boolean },
	): Promise<number[]>
	{
		return invitationService.restoreFiredUsers(request, analyticsData);
	}

	static trackAction(
		event: string,
		options: PopupAnalyticsContext,
	): void
	{
		trackPopupAction(event, options);
	}
}

function prepareGlobalError(
	errors: InvitationError[],
	isUnknown: boolean,
): Pick<InvitationResult, 'resultPhrase' | 'resultMessage'>
{
	for (const { code, message } of errors)
	{
		const phrase = getInvitationErrorPhrase(code);
		if (phrase)
		{
			return { resultPhrase: phrase, resultMessage: null };
		}

		const text = normalizeErrorMessage(message);
		if (text !== '')
		{
			return { resultPhrase: null, resultMessage: text };
		}
	}

	return {
		resultPhrase: isUnknown ? 'INTRANET_INVITATION_POPUP_CONTENT_SEND_UNKNOWN' : COMMON_ERROR_PHRASE,
		resultMessage: null,
	};
}

function isRejected(errors: InvitationError[]): boolean
{
	return errors.length > 0
		&& errors.every(({ code }) => Type.isString(code) && REJECTED_ERROR_CODES.has(code))
	;
}

function getInvitationErrors(error: unknown): InvitationError[]
{
	if (!Type.isPlainObject(error))
	{
		return [];
	}

	const source = error as Record<string, unknown>;
	if (!Type.isArray(source.errors))
	{
		return [];
	}

	return source.errors
		.map((item) => normalizeInvitationError(item))
		.filter((item): item is InvitationError => item !== null)
	;
}

function normalizeInvitationError(value: unknown): InvitationError | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const source = value as Record<string, unknown>;
	const customData = Type.isPlainObject(source.customData)
		? normalizeInvitationErrorCustomData(source.customData as Record<string, unknown>)
		: undefined
	;

	return {
		code: Type.isString(source.code) ? source.code : undefined,
		message: Type.isString(source.message) ? source.message : undefined,
		customData,
	};
}

function normalizeInvitationErrorCustomData(source: Record<string, unknown>): InvitationError['customData']
{
	return {
		emailList: normalizeStringList(source.emailList),
		phoneList: normalizeStringList(source.phoneList),
		invitationIndex: Type.isNumber(source.invitationIndex) && Number.isInteger(source.invitationIndex)
			? source.invitationIndex
			: undefined,
	};
}

function normalizeStringList(value: unknown): string[] | undefined
{
	return Type.isArray(value) && value.every((item) => Type.isString(item)) ? value : undefined;
}
