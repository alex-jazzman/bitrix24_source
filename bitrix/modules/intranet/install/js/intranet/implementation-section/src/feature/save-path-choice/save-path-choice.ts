import { useImplementationSectionStore } from '../../model/implementation-section/implementation-section-store';
import { LoadPage } from '../load-page/load-page';

export class SavePathChoice
{
	static async execute(path: string, lifecycle: LoadPage = new LoadPage(useImplementationSectionStore())): Promise<void>
	{
		if (path !== 'self' && path !== 'integrator')
		{
			return;
		}
		await lifecycle.runMutation(() => lifecycle.client.selectSetupPath(path), () => {
			if (!lifecycle.store.page)
			{
				return false;
			}
			lifecycle.store.$patch({ page: { header: { setupPath: path } } });

			return true;
		}, () => true);
	}
}
