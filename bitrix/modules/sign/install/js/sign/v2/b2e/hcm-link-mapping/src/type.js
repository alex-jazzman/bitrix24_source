import type { Api } from 'sign.v2.api';

export type HrmLinkOptions = {
	api: Api,
	documentId: number,
};

// Payload of BX.Humanresources.HcmLink.DataMapper:onMemberRemoveRequested, published by the window
// of the preparation of the document.
export type MemberRemoveRequest = {
	userId: number,
	companyId: number,
	documentUid: string,
};
