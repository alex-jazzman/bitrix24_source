type AssignmentNotificationOptions = {
	load: () => Promise<{ status?: string, data?: { assignmentNotification?: { token: string, presetId: string } | null } } | undefined>,
	acknowledge: (token: string) => Promise<{ data?: { acknowledged?: boolean } } | undefined>,
	onAcknowledged: (token: string) => void,
	show: (params: { onTap: () => void, onClose: (senderId: string) => void }) => { close: () => void } | null,
};
