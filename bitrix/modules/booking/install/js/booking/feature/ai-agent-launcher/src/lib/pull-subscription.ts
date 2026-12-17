import { Runtime } from 'main.core';

type SetupTemplateExports = {
	SetupTemplate: {
		subscribeOnPull: () => void,
	},
};

let isPullSubscribed = false;

export async function prepareChannel(): Promise<void>
{
	const { SetupTemplate } = await Runtime.loadExtension('bizproc.setup-template')
		.then((exports: unknown): SetupTemplateExports => exports as SetupTemplateExports);

	if (!isPullSubscribed)
	{
		SetupTemplate.subscribeOnPull();
		isPullSubscribed = true;
	}
}
