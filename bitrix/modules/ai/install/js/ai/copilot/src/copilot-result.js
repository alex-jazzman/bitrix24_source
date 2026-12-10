import { Dom, Tag } from 'main.core';

export class CopilotResult
{
	#container: HTMLElement;
	#contentContainer: HTMLElement;
	#rawResult: string;

	render(): HTMLElement
	{
		this.#contentContainer = Tag.render`<div class="ai__copilot-result-content"></div>`;
		this.#container = Tag.render`<div class="ai__copilot-result">${this.#contentContainer}</div>`;
		this.#rawResult = '';

		return this.#container;
	}

	addResult(result: string, resultPreview: ?string, responseFormat: string = 'default'): void
	{
		this.#rawResult = result;
		const preview = resultPreview ?? result;
		if (responseFormat === 'html')
		{
			this.#contentContainer.insertAdjacentHTML('beforeend', preview);
		}
		else
		{
			const lines = String(preview).split(/\r\n|\r|\n/);
			lines.forEach((line, index) => {
				if (index > 0)
				{
					this.#contentContainer.append(this.#contentContainer.ownerDocument.createElement('br'));
				}

				if (line !== '')
				{
					this.#contentContainer.append(this.#contentContainer.ownerDocument.createTextNode(line));
				}
			});
		}

		if (this.#contentContainer.hasChildNodes())
		{
			Dom.addClass(this.#container, '--has-content');
		}
		else
		{
			Dom.removeClass(this.#container, '--has-content');
		}
	}

	clearResult(): void
	{
		this.#rawResult = '';
		this.#contentContainer.innerHTML = '';
		Dom.removeClass(this.#container, '--has-content');
	}

	getResult(): string
	{
		return this.#rawResult;
	}
}
