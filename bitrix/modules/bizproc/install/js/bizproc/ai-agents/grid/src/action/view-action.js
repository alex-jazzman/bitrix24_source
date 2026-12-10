import { type ViewActionParams } from '../types';
import { ACTION_TYPE } from '../constants';
import { BaseAction } from './base-action';

export class ViewAction extends BaseAction
{
	static getActionId(): string
	{
		return ACTION_TYPE.VIEW;
	}

	async run(): Promise<void>
	{
		await super.run();
		this.#openViewer();
	}

	setActionParams(params: ViewActionParams): void
	{
		super.setActionParams(params);

		this.viewUri = params.viewUri;
	}

	#openViewer(): void
	{
		if (!this.viewUri)
		{
			return;
		}

		window.open(this.viewUri, '_blank');
	}
}
