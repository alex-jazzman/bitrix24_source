import {
	type InvitationOperationCompleteData,
	type RestorableUser,
} from '../../const/types';
import { type ContactServerError } from '../prepare-contacts/prepare-contacts';

export type InvitationOperationContext = Omit<InvitationOperationCompleteData, 'status' | 'invitedUserIds'> & {
	departmentIds: number[],
};

export type InvitationResult = {
	completion: InvitationOperationCompleteData,
	contactErrors: ContactServerError[],
	firstInvalidClientId: string | null,
	resultPhrase: string | null,
	resultMessage: string | null,
	shouldClearContacts: boolean,
	shouldFinish: boolean,
	restore: {
		userList: RestorableUser[],
		isRestoreUsersAccessAvailable: boolean,
		departmentIds: number[],
		workgroupIds: number[],
	} | null,
};
