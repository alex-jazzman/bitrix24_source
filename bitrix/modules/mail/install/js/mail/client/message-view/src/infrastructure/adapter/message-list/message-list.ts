type SliderWindow = Window & {
	BX?: {
		SidePanel?: {
			Instance?: {
				postMessage?(source: Window, eventId: string, data: Record<string, unknown>): void,
			},
		},
	},
};

/** The word of a slider the list of letters answers by reading its rows again (`mail.client.message.list`). */
export const MESSAGE_LIST_RELOAD_EVENT = 'mail-message-reload-grid';

export function askMessageListReload(source: Window = window): void
{
	const topWindow = (source.top ?? source) as SliderWindow;
	topWindow.BX?.SidePanel?.Instance?.postMessage?.(source, MESSAGE_LIST_RELOAD_EVENT, {});
}
