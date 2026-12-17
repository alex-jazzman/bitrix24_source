import { ImplementationSectionApplication, type ImplementationSectionAppOptions }
	from './application/implementation-section-app';
import { implementationSectionClient }
	from './infrastructure/service/implementation-section-client/implementation-section-client';
import { SectionUpdateHandler } from './infrastructure/pull/section-update-handler/section-update-handler';

export class ImplementationSectionApp extends ImplementationSectionApplication
{
	constructor(container: HTMLElement, options: ImplementationSectionAppOptions = {})
	{
		super(container, implementationSectionClient, (execute) => new SectionUpdateHandler(undefined, execute), options);
	}

	static mount(container: HTMLElement, options: ImplementationSectionAppOptions = {}): ImplementationSectionApp
	{
		return new this(container, options);
	}
}

export type { ImplementationSectionAppOptions };
export { tryApplyStepUpdate } from './feature/apply-step-update/apply-step-update';
