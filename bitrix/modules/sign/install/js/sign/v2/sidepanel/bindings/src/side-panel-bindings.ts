import { type RuleOptions, type SliderManager } from 'main.sidepanel';

type SidePanel = Pick<SliderManager, 'bindAnchors'>;

export class SidePanelBindings
{
	#sidePanel: SidePanel;

	constructor(sidePanel: SidePanel)
	{
		this.#sidePanel = sidePanel;
	}

	register(): void
	{
		const rules: RuleOptions[] = [
			{
				condition: ['^/sign/b2e/hand-out/(\\d+)/(?:[?#].*)?$'],
				options: {
					cacheable: false,
					width: 1200,
				},
			},
		];
		this.#sidePanel.bindAnchors({
			rules,
		});
	}
}
