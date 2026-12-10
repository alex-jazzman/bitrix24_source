export type WorkflowCommentsCounter = {
	all: number,
	new: number,
};

export type WorkflowCommentsProps = {
	workflowId: string,
	commentCounter?: WorkflowCommentsCounter | null,
	/** the discussion of a process is held in a chat; without it the button opens the former page */
	isWorkflowChatEnabled?: boolean,
	/** null until somebody writes about the process: the chat appears at the turn to the discussion */
	chatId?: number | null,
};
