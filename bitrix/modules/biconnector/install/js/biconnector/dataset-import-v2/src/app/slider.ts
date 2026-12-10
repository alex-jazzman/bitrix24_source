import { Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { FocusMonitor } from 'ui.a11y';

type ConnectionParams = {
	connectionId?: number,
	connectionType?: string,
	tableName?: string,
	connectionIsSupportMapping?: boolean | string,
};

type SectionsConfig = Record<string, Record<string, boolean | string>>;

type SliderOpenOptions = {
	/**
	 * Where the focus goes once the slider has closed, when the element that opened it is gone by then
	 * (the window and the slider of a new connection close before the import opens).
	 */
	onCloseComplete?: () => HTMLElement | null,
};

const COMPONENT_LINK = '/bitrix/components/bitrix/biconnector.dataset.import.v2/slider.php';

export class Slider
{
	static open(
		sourceId: string,
		datasetId: number = 0,
		connection: ConnectionParams = {},
		sectionsConfig: SectionsConfig = {},
		options: SliderOpenOptions = {},
	): void
	{
		const params: Record<string, string> = { sourceId };
		if (datasetId)
		{
			params.datasetId = String(datasetId);
		}

		const query: string[] = Object.entries(params).map(
			([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
		);

		if (connection && typeof connection === 'object' && Object.keys(connection).length > 0)
		{
			Object.entries(connection).forEach(([key, value]) => {
				query.push(`${encodeURIComponent(`connection[${key}]`)}=${encodeURIComponent(String(value))}`);
			});
		}

		if (sectionsConfig && typeof sectionsConfig === 'object' && Object.keys(sectionsConfig).length > 0)
		{
			Object.entries(sectionsConfig).forEach(([section, config]) => {
				Object.entries(config).forEach(([property, value]) => {
					const key = `sectionsConfig[${section}][${property}]`;
					query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
				});
			});
		}

		const url = query.length > 0 ? `${COMPONENT_LINK}?${query.join('&')}` : COMPONENT_LINK;

		const getReturnTarget = options?.onCloseComplete;
		SidePanel.Instance.open(url, {
			allowChangeHistory: false,
			cacheable: false,
			customLeftBoundary: 0,
			...(Type.isFunction(getReturnTarget)
				? { events: { onCloseComplete: () => Slider.restoreFocus(getReturnTarget()) } }
				: {}
			),
		});
	}

	/**
	 * A focus the page still holds stays where it is; a lost one goes to the target. The mouse keeps the page as is.
	 */
	private static restoreFocus(target: HTMLElement | null): void
	{
		if (!target || !target.isConnected || FocusMonitor.Instance.getLastInputModality() === 'pointer')
		{
			return;
		}

		const active = target.ownerDocument.activeElement;
		const isLost = !active || active === target.ownerDocument.body || !active.isConnected;
		if (isLost)
		{
			target.focus();
		}
	}
}
