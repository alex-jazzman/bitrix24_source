// The answers to onBeforeSendMessage of the messenger (BeforeSendMessageAction of im.v2.component.textarea).
export const SendDecision = Object.freeze({
	proceed: 'proceed',
	cancelKeepText: 'cancelKeepText',
} as const);

export type SendDecision = typeof SendDecision[keyof typeof SendDecision];
