import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { ProgressBar, ProgressBarOptions } from 'ui.progressbar';
import 'ui.design-tokens';

import { Messages } from './deletion-manager';

type FailedEntity = {
	message: string;
	customData?: { info?: { title?: string } };
};

type Params = {
	entityIds: number[];
	containerId: string;
	onAfterTextClick?: Function;
	messages: Messages;
};

export class Panel
{
	#entityIds: number[] = [];
	#containerId: string;
	#progressBar: ProgressBar;
	#wrapper: ?HTMLElement;
	#messages: Messages;

	constructor(params: Params)
	{
		const { entityIds, containerId, onAfterTextClick, messages } = params;
		this.#entityIds = entityIds;
		this.#containerId = containerId;
		this.#messages = messages;

		const options = this.#getProgressBarOptions();
		if (Type.isFunction(onAfterTextClick))
		{
			options.clickAfterCallback = onAfterTextClick;
		}

		this.#progressBar = new ProgressBar(options);
	}

	#getProgressBarOptions(): ProgressBarOptions
	{
		const options = {
			value: 0,
			maxValue: 0,
			statusType: ProgressBar.Status.COUNTER,
			textBefore: Loc.getMessage(this.#messages.textBefore),
			textAfter: Loc.getMessage(this.#messages.textAfter),
			colorBar: '#ebcd2c',
			colorTrack: '#f2e59e',
		};

		if (Type.isArrayFilled(this.#entityIds))
		{
			options.maxValue = this.#entityIds.length;
		}

		return options;
	}

	render(): void
	{
		Dom.append(this.#getWrapperElement(), this.#getContainerElement());

		this.#progressBar.renderTo(this.#wrapper);
	}

	#getWrapperElement(): HTMLElement
	{
		if (!this.#wrapper)
		{
			// The progress panel is the whole of what a batch operation shows while it runs, so it
			// carries an anchor of its own: an e2e test has no other way of telling a batch restore
			// from two single ones, and the text inside it is a phrase of the portal language.
			this.#wrapper = Tag.render`<div class="recyclebin-list-grid-panel" data-testid="recyclebin-deletion-manager-panel"></div>`;
		}

		return this.#wrapper;
	}

	setProgress(value: number, maxValue: ?number = null): Panel
	{
		if (maxValue !== null)
		{
			this.#progressBar.setMaxValue(maxValue);
		}

		this.#progressBar.update(value);

		return this;
	}

	showResult(errors: FailedEntity[], hasFailed: boolean = false): Panel
	{
		let textBefore = '';

		const successCount = Math.max(this.#progressBar.getValue() - errors.length, 0);

		if (!hasFailed && successCount > 0)
		{
			textBefore += Loc.getMessage(
				this.#messages.successCount,
				{ '#COUNT#': successCount },
			);
		}

		// An operation that broke off is no result: every record it never confirmed stays where it was,
		// so a failure counts the whole remainder of the operation among the ones it could not do. The
		// count of the successful ones alone would read as a success even where the reasons are missing.
		const failedCount = hasFailed
			? Math.max(this.#progressBar.getMaxValue() - successCount, errors.length)
			: errors.length;

		if (failedCount > 0)
		{
			if (textBefore !== '')
			{
				textBefore += '. ';
			}

			textBefore += Loc.getMessage(
				this.#messages.failedCount,
				{ '#COUNT#': failedCount },
			);

			this.#showErrors(errors);
		}

		this.#progressBar
			.setTextBefore(textBefore)
			.setClickAfterCallback(() => this.close())
			.setTextAfter(Loc.getMessage('RECYCLEBIN_DM_PROGRESSBAR_CLOSE'))
		;

		return this;
	}

	#showErrors(errors: FailedEntity[]): void
	{
		errors.forEach((error) => {
			Dom.append(this.#createErrorElement(error), this.#wrapper);
		});
	}

	#createErrorElement(error: FailedEntity): HTMLElement
	{
		// Tag.render glues the reason in as raw HTML and Text.encode lets a value that is no string
		// through as it is, so only a filled string of the answer reaches the markup.
		const reason = [error.customData?.info?.title, error.message]
			.filter((part) => Type.isStringFilled(part))
			.map((part) => Text.encode(part))
			.join(': ')
		;

		return Tag.render`<div class="recyclebin-list-grid-panel-row">${reason}</div>`;
	}

	close(force: boolean = false): void
	{
		this.hide();

		if (force)
		{
			this.remove();

			return;
		}

		setTimeout(() => this.remove(), 400);
	}

	remove(): void
	{
		Dom.remove(this.#wrapper);
	}

	hide(): void
	{
		Dom.addClass(this.#wrapper, '--hidden');
	}

	#getContainerElement(): HTMLElement
	{
		return document.getElementById(this.#containerId);
	}
}
