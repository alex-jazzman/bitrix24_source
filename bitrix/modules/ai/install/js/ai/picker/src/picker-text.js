import { Tag, Loc } from 'main.core';
import UI from './ui/index';
import { PickerBase } from './picker-base';
import type { PickerBaseProps } from './picker-base';
import './css/picker-text.css';

export type Agreement = {
	title: string;
	text: string;
	accepted: boolean;
}

export class PickerText extends PickerBase
{
	constructor(props: PickerBaseProps = {}) {
		super(props);

		this.pickerType = 'text';

		this.setEventNamespace('AI:PickerText');
	}

	render(): HTMLElement
	{
		return Tag.render`
			<div class="ai__picker-text">
				${this.renderTextMessage()}
				${this.#renderHistory()}
			</div>
		`;
	}

	#renderHistory(): HTMLElement {
		this.initHistory();

		this.historyContainer = Tag.render`
			<div class="ai__picker-text_history">
				${this.isToolingLoading ? this.#renderHistoryLoadingState() : this.history.render()}
			</div>
		`;

		return this.historyContainer;
	}

	initHistory(): void
	{
		const generate = (prompt) => {
			const engine = this.engines.find((e) => e.selected);
			const engineCode = engine?.code ?? this.engines[0].code;

			return this.onGenerate(prompt, engineCode);
		};

		this.history = new UI.HistoryText({
			items: this.items,
			capacity: this.capacity,
			onGenerate: generate,
			onSelect: (item) => this.handleSelect({ data: { item } }),
			onCopy: (item) => this.handleCopy({ data: { item } }),
		});
	}

	#renderHistoryLoadingState(): HTMLElement
	{
		return Tag.render`
			<div class="ai__picker-text_history-loader">${Loc.getMessage('AI_JS_PICKER_HISTORY_LOADING')}</div>
		`;
	}

	async acceptAgreement(engineCode: string): Promise {
		return this.engine.acceptTextAgreement(engineCode);
	}
}
