import { Dom, Text, Type } from 'main.core';

export type TemplateStartConfig = {
	templateId: number,
	signedDocumentType: string,
	triggerType: string,
};

export type TemplateStartLauncherOptions = {
	start: (config: TemplateStartConfig, onStarted: () => void) => Promise<void>,
	onStarted: (templateId: number) => void,
};

/**
 * Starts a template of a row through the start form and keeps the row from a second start while the
 * form is open: the start is guarded on the client only.
 */
export class TemplateStartLauncher
{
	#start: (config: TemplateStartConfig, onStarted: () => void) => Promise<void>;
	#onStarted: (templateId: number) => void;
	#pendingTemplateIds: Set<number> = new Set();

	constructor(options: TemplateStartLauncherOptions)
	{
		this.#start = options.start;
		this.#onStarted = options.onStarted;
	}

	launch(config: TemplateStartConfig, button: ?HTMLElement = null): Promise<void>
	{
		const templateId = Text.toInteger(config?.templateId);
		if (templateId <= 0 || this.isLocked(templateId))
		{
			return Promise.resolve();
		}

		this.#pendingTemplateIds.add(templateId);
		this.#lockButton(button);

		let isStarted = false;
		const startConfig: TemplateStartConfig = {
			templateId,
			signedDocumentType: config.signedDocumentType,
			triggerType: config.triggerType,
		};

		return this.#runStart(startConfig, () => {
			isStarted = true;
		})
			.catch((error) => {
				console.error(error);
			})
			.then(() => {
				this.#pendingTemplateIds.delete(templateId);
				this.#unlockButton(button);

				if (isStarted)
				{
					this.#onStarted(templateId);
				}
			})
		;
	}

	isLocked(templateId: number): boolean
	{
		return this.#pendingTemplateIds.has(Text.toInteger(templateId));
	}

	#runStart(config: TemplateStartConfig, onStarted: () => void): Promise<void>
	{
		try
		{
			return Promise.resolve(this.#start(config, onStarted));
		}
		catch (error)
		{
			return Promise.reject(error);
		}
	}

	#lockButton(button: ?HTMLElement): void
	{
		if (!Type.isElementNode(button))
		{
			return;
		}

		Dom.attr(button, {
			disabled: 'disabled',
			'aria-disabled': 'true',
			'aria-busy': 'true',
		});
	}

	#unlockButton(button: ?HTMLElement): void
	{
		if (!Type.isElementNode(button))
		{
			return;
		}

		Dom.attr(button, {
			disabled: null,
			'aria-disabled': null,
			'aria-busy': null,
		});
	}
}
