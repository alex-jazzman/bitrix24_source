import { type MemberRoleType } from 'sign.type';
import { type CompositionInput } from 'sign.v2.api';
import { type RecipientDocumentContext } from 'sign.v2.b2e.hand-out-recipients';

export const UserPartyViewMode = {
	edit: 'edit',
	view: 'view',
};

/**
 * Signer entity of the selector: entityId is a string, as the server validation of signer
 * entities expects it (`^\d+$|^\d+:F$`).
 */
export type PreselectedSignerEntity = {
	entityType: string,
	entityId: string,
}

export type UserPartyOptions = {
	mode: ?string,
	region?: string,
	preselectedUserIds: [],
	preselectedSigners: ?Array<PreselectedSignerEntity>,
	b2eSignersLimitCount: ?Number,
	role: MemberRoleType,
	handOutEnabled?: boolean,
}

export type UserPartyHandOutContext = RecipientDocumentContext;

export type UserPartyRecipientSelection = CompositionInput & {
	deliveryMethods: string[],
};
