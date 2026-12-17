declare type SidebarOpenlineMenuState = {
	session: OpenlinesSessionModelState | null,
	crm: OpenlinesCrm | null,
	currentUserId: number,
	dialogOwnerId: number,
	canSpam: boolean,
};

declare type SidebarOpenlineSpamConfirmParams = {
	title: string,
	destructionText: string,
	onDestruct: () => void,
	onCancel: () => void,
};
