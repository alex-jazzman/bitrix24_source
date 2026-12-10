import { Runtime } from 'main.core';
import { Button, ButtonSize, ButtonColor } from 'ui.buttons';
import { taskButtonAirAppearance, DELEGATE_AIR_STYLE, UserStatus } from 'bizproc.task';

/**
 * The components the Air view of the card is drawn with. The card is handed them rather than importing them
 * where they are used: the harness of the unit tests of a template cannot reach the namespaces of extensions,
 * so a case gives the card views of its own.
 */
export type AirViews = {
	Button: typeof Button,
	ButtonSize: typeof ButtonSize,
	taskButtonAirAppearance: typeof taskButtonAirAppearance,
	DELEGATE_AIR_STYLE: string,
};

/** The components the decisions of the card are drawn with in either view (see `renderTaskButtons`). */
export type TaskButtonViews = AirViews & {
	ButtonColor: typeof ButtonColor,
	UserStatus: typeof UserStatus,
};

/**
 * The components the Air skeleton of the card (the navigation and the warning) is mounted with. Their extensions
 * are not imported: a card without the Air view would pay for them on every opening. The server loads them with
 * the Air template, so the load answers without a request.
 */
export type AirLayoutViews = {
	NavigationPanel: Function,
	Alert: Function,
	AlertDesign: { tinted: string },
	openTimeline: (workflowId: string) => void,
};

export function getAirViews(): AirViews
{
	return {
		Button,
		ButtonSize,
		taskButtonAirAppearance,
		DELEGATE_AIR_STYLE,
	};
}

export function getTaskButtonViews(): TaskButtonViews
{
	return {
		...getAirViews(),
		ButtonColor,
		UserStatus,
	};
}

export function loadAirLayoutViews(): Promise<AirLayoutViews>
{
	return Promise.all([
		Runtime.loadExtension('ui.navigationpanel'),
		Runtime.loadExtension('ui.system.alert'),
	]).then(([navigation, alert]) => ({
		NavigationPanel: navigation.NavigationPanel,
		Alert: alert.Alert,
		AlertDesign: alert.AlertDesign,
		// read off the page at the click, as the inline handler of the legacy tab does
		openTimeline: (workflowId: string): void => {
			BX.Bizproc.Workflow.Timeline.open({ workflowId });
		},
	}));
}
