import { type TooltipBalloon } from './balloon';

export class Tooltip
{
	private static disabled: boolean = false;
	static tooltipsList: Record<string, TooltipBalloon> = {};

	static disable(): void
	{
		this.disabled = true;
	}

	static enable(): void
	{
		this.disabled = false;
	}

	static getDisabledStatus(): boolean
	{
		return this.disabled;
	}

	static getLoader(): string
	{
		return '/bitrix/tools/tooltip.php';
	}

	static getIdPrefix(): string
	{
		return 'bx-ui-tooltip-';
	}
}
