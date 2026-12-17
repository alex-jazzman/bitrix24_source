/* global $Values -- a built-in Flow type operator, unknown to the linter */

export const ChatEmbeddedApplication = {
	task: 'task',
	aiAssistantWidget: 'aiAssistantWidget',
	workflow: 'workflow',
};

export type ChatEmbeddedApplicationType = $Values<typeof ChatEmbeddedApplication>;
export type ChatEmbeddedApplicationInstance = {
	render: (element: HTMLElement | string) => Promise,
};
