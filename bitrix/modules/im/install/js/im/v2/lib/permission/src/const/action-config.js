import { UserRole, ActionByRole } from 'im.v2.const';

export const MinimalRoleForAction = {
	[ActionByRole.readMessage]: UserRole.member,
	[ActionByRole.setReaction]: UserRole.member,
	[ActionByRole.openMessageMenu]: UserRole.member,
	[ActionByRole.openAvatarMenu]: UserRole.member,
	[ActionByRole.subscribeToComments]: UserRole.member,
	// a thread rule is never below MEMBER on the server, so the floor never argues with the threshold
	// the chat sends - it refuses a reader with no membership where the group check does not run
	[ActionByRole.createThread]: UserRole.member,
	[ActionByRole.postInThread]: UserRole.member,

	[ActionByRole.openComments]: UserRole.guest,
	[ActionByRole.openSidebar]: UserRole.guest,

	[ActionByRole.deleteHistoryForSelf]: UserRole.member,
	[ActionByRole.deleteHistoryForAll]: UserRole.member,
};
