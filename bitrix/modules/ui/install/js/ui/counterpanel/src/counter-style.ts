import { CounterColor, CounterStyle, type CounterStyleValue } from 'ui.cnt';

export function getCounterStyleByColor(color: string | undefined): CounterStyleValue
{
	if (color === CounterColor.DANGER)
	{
		return CounterStyle.FILLED_ALERT;
	}

	if (color === CounterColor.SUCCESS)
	{
		return CounterStyle.FILLED_SUCCESS;
	}

	return CounterStyle.OUTLINE_NO_ACCENT;
}
