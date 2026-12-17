import { Button } from './button/button';
import { Widget } from './widget';

export class Factory
{
	static getSessionBoostButton(_containerId: string): Button
	{
		return new Button();
	}

	static getToolbarSessionBoostButton(_selector: string): Button
	{
		return new Button();
	}

	static getSessionBoostWidget(): Widget
	{
		return Widget.getInstance();
	}
}
