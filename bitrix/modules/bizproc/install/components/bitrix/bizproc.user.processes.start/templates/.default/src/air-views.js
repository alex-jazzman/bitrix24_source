import { Runtime } from 'main.core';

/**
 * The components the Air cells of «Запуск процессов» are mounted with. The cells are handed them rather than
 * importing them where they are used: the harness of the unit tests of a template cannot reach the namespaces
 * of extensions, so a case gives the cells views of its own.
 */
export type AirCellViews = {
	AvatarRound: Function,
	Widget: Function,
	initHints: (container: HTMLElement) => void,
};

/**
 * The avatar of ui and the widget are not imported: the list without the Air view would pay for the avatar on every
 * load, and the module of the template is read by the unit tests, whose harness cannot reach the widget. The server
 * loads both with the Air view, so the load answers without a request.
 */
export function loadAirCellViews(): Promise<AirCellViews>
{
	return Runtime.loadExtension(['ui.avatar', 'bizproc.workflow.instances.widget']).then((exports) => ({
		AvatarRound: exports.AvatarRound,
		Widget: exports.Widget,
		initHints: (container: HTMLElement): void => {
			BX.UI.Hint.init(container);
		},
	}));
}
