import { postFile } from '../request';

export const BulkActionType = Object.freeze({
	approve: 'approve',
	reject: 'reject',
	download: 'download',
});

export type BulkActionTypeValue = 'approve' | 'reject' | 'download';
export type BulkActionProcessTypeValue = 'approve' | 'reject';

type BulkActionProcessParams = {
	actionType: BulkActionProcessTypeValue,
	memberIds: number[],
};

export class MyDocumentsApi
{
	getBulkActionProcessOptions({ actionType, memberIds }: BulkActionProcessParams): Object
	{
		return {
			controller: 'sign.api_v1.b2e.document.member',
			action: 'processBulk',
			params: {
				data: {
					actionType,
					memberIds: [...memberIds],
				},
			},
		};
	}

	downloadArchive(memberIds: number[], format: 'print' | 'signed')
	{
		return postFile('sign.api_v1.b2e.document.member.downloadArchive', {
			memberIds: [...memberIds],
			format,
		});
	}
}
