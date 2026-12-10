import { Dom, Runtime, Tag } from 'main.core';

export class EmbedView
{
	#container: HTMLElement | null = null;
	#loadErrorMessage: string;

	constructor(loadErrorMessage: string)
	{
		this.#loadErrorMessage = loadErrorMessage;
	}

	getContainer(): HTMLElement
	{
		this.#container ??= Tag.render`<div class="vibecodeconnector-embed" style="height: 100%;"></div>`;

		return this.#container;
	}

	getFrameWindow(): Window | null | undefined
	{
		return this.getContainer().querySelector('iframe')?.contentWindow;
	}

	mountLayout(html: string): Promise<void>
	{
		return Runtime.html(this.getContainer(), html);
	}

	showLoadError(): void
	{
		const container = this.getContainer();
		Dom.clean(container);
		Dom.append(
			Tag.render`
				<div class="vibecodeconnector-embed__error" role="alert" data-testid="vibecodeconnector-embed-error">
					${this.#loadErrorMessage}
				</div>
			`,
			container,
		);
	}
}
