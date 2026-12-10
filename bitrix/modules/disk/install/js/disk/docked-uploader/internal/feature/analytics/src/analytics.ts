import { sendData, type AnalyticsOptions } from 'ui.analytics';

// Point of embedding carried by every limit-popup event (AC-059, Q-F1 default): the
// docked uploader of Disk. The scheme is the common cross-module limit-popup contract
// (Disk / Tasks / Chats / Feed), not a Disk-local one - only the entry point is ours.
// The Disk page keeps the v1 value so the v1 series goes on unbroken; any other portal page
// gets a value of its own (AC-035, Q-3 default).
const ENTRY_POINT = 'disk_docked_uploader';
const PORTAL_ENTRY_POINT = 'disk_docked_uploader_portal';
const TOOL = 'disk';
const CATEGORY = 'limit_popup';

/**
 * Limit-popup analytics events (ADR limit-popup analytics section). Opening (the click on
 * the details link is the same instant) and closing - and nothing else: the popup's own
 * buttons are the external module's to render AND to log, so the widget carries no event
 * for them (AC-031/059).
 */
export const LimitPopupEvent = Object.freeze({
	Show: 'show',
	Close: 'close',
});

export type LimitPopupEventValue = typeof LimitPopupEvent[keyof typeof LimitPopupEvent];

// The page the widget stands on, as the queue model names it (WidgetSurface). Repeated here
// rather than imported: this feature carries no edge to the model. An unknown surface is
// reported as the Disk page - the only one v1 had.
export type LimitPopupSurface = 'disk' | 'portal';

/**
 * Client analytics of the single limit popup (P4.T5, AC-059). Emits show / close through
 * ui.analytics (BX.UI.Analytics.sendData), each tagged with the docked-uploader entry point
 * so the common popup scheme attributes the event to this surface.
 *
 * Scope guard: the successful-upload parity event (AC-061) is emitted by the backend on
 * durable commit (FileCommitService) and is deliberately NOT duplicated here; state
 * logging (quota stops / errors, AC-060) is likewise a backend concern.
 */
class LimitPopupAnalyticsManager
{
	// Builds the analytics payload (the entry-point tagging is the testable logic; sendData
	// is the I/O). c_section carries the docked-uploader entry point of the given surface.
	buildData(
		event: LimitPopupEventValue,
		code: string | null = null,
		surface: LimitPopupSurface | null = null,
	): AnalyticsOptions
	{
		return {
			tool: TOOL,
			category: CATEGORY,
			event,
			c_section: surface === 'portal' ? PORTAL_ENTRY_POINT : ENTRY_POINT,
			...(code !== null && code !== '' ? { type: code } : {}),
		};
	}

	send(event: LimitPopupEventValue, code: string | null = null, surface: LimitPopupSurface | null = null): void
	{
		sendData(this.buildData(event, code, surface));
	}

	show(code: string | null = null, surface: LimitPopupSurface | null = null): void
	{
		this.send(LimitPopupEvent.Show, code, surface);
	}

	close(code: string | null = null, surface: LimitPopupSurface | null = null): void
	{
		this.send(LimitPopupEvent.Close, code, surface);
	}
}

export const LimitPopupAnalytics = new LimitPopupAnalyticsManager();
