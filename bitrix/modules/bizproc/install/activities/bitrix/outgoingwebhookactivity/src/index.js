import { Dom, Event, Tag, Text, Type } from 'main.core';
import './style.css';

type SelectOptions = { [string]: string };

type RenderableField = {
	Type: string,
	Name: string,
	FieldName: string,
	Value: mixed,
	Default?: mixed,
	Required?: boolean,
	AllowSelection?: boolean,
	Options?: SelectOptions,
};

type ControlOptions = {
	fieldName: string,
	documentType: Array<string>,
	defaultValue?: mixed,
	minValue?: number,
	maxValue?: number,
	pairedField?: RenderableField,
	addRowCaption?: string,
	nameColumnCaption?: string,
	valueColumnCaption?: string,
	sectionCaption?: string,
	fieldErrorCaption?: string,
};

type Field = {
	controlId: string,
	fieldName: string,
	property: { Name: string, FieldName: string, Options: ControlOptions },
	value: mixed,
};

type Pair = { NAME?: string, VALUE?: string };

const RENDER_MODE = 'designer';
const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
const SUMMARY_SEPARATOR = ' · ';

export class OutgoingWebHookActivityRenderer
{
	#pendingFields: Array<{ item: Object, container: HTMLElement, options: ControlOptions }> = [];
	#isFlushScheduled: boolean = false;
	#renderings: Array<Promise<void>> = [];
	#renderFinishedHandlers: Set<Function> = new Set();
	#rowIndex: number = 0;

	getControlRenderers(): Object
	{
		return {
			webhookParams: (field: Field) => this.#renderParams(field),
			webhookExtra: (field: Field) => this.#renderExtra(field),
		};
	}

	#renderParams(field: Field): HTMLElement
	{
		const options = this.#getOptions(field);
		const table = this.#renderPairsTable(options, field.value);

		return this.#renderSection(
			field.property.Name,
			table,
			`bizproc-webhook-section-${OutgoingWebHookActivityRenderer.#toTestId(options.fieldName)}`,
			() => {
				const filled = OutgoingWebHookActivityRenderer.#countFilledPairs(table);

				return filled > 0 ? String(filled) : '';
			},
		);
	}

	#renderPairsTable(options: ControlOptions, value: mixed): HTMLElement
	{
		const rows = Tag.render`<div class="bizproc-webhook-pairs__rows"></div>`;

		this.#toPairs(value).forEach((pair) => Dom.append(this.#renderPairRow(options, pair), rows));

		const setId = OutgoingWebHookActivityRenderer.#toTestId(options.fieldName);
		const addButton = Tag.render`
			<span class="bizproc-webhook-pairs__add" data-testid="bizproc-webhook-pairs-add-${setId}">
				<span class="ui-icon-set --plus-l"></span>
				${Text.encode(options.addRowCaption ?? '')}
			</span>
		`;
		Event.bind(addButton, 'click', () => {
			Dom.append(this.#renderPairRow(options), rows);
			this.#notifyChange(rows);
		});

		return Tag.render`
			<div class="bizproc-webhook-pairs" data-testid="bizproc-webhook-pairs-${setId}">
				<div class="bizproc-webhook-pairs__head">
					<div class="bizproc-webhook-pairs__cell">${Text.encode(options.nameColumnCaption ?? '')}</div>
					<div class="bizproc-webhook-pairs__cell">${Text.encode(options.valueColumnCaption ?? '')}</div>
				</div>
				${rows}
				${addButton}
			</div>
		`;
	}

	static #countFilledPairs(table: HTMLElement): number
	{
		return [...table.querySelectorAll('.bizproc-webhook-pairs__name')]
			.filter((input) => input.value.trim() !== '')
			.length
		;
	}

	#renderExtra(field: Field): HTMLElement
	{
		const options = this.#getOptions(field);
		const paired = options.pairedField ?? {};
		const timeout = Tag.render`
			<input
				type="number"
				class="bizproc-webhook__input bizproc-webhook__timeout"
				data-testid="bizproc-webhook-timeout"
				name="${Text.encode(options.fieldName)}"
				min="${Text.encode(String(options.minValue ?? ''))}"
				max="${Text.encode(String(options.maxValue ?? ''))}"
				value="${Text.encode(String(field.value ?? options.defaultValue ?? ''))}"
			>
		`;
		const behaviour = this.#renderSelect(
			paired.FieldName,
			paired.Options,
			paired.Value ?? paired.Default,
			'bizproc-webhook-error-behaviour',
		);

		const body = Tag.render`
			<div class="bizproc-webhook-fields">
				${this.#renderLabeledField(field.property.Name, timeout)}
				${this.#renderLabeledField(paired.Name ?? '', behaviour)}
			</div>
		`;

		return this.#renderSection(
			options.sectionCaption ?? field.property.Name,
			body,
			'bizproc-webhook-section-extra',
			() => [timeout.value, paired.Options?.[behaviour.value]].filter(Boolean).join(SUMMARY_SEPARATOR),
		);
	}

	#renderMessage(text: string, testId: string): HTMLElement
	{
		const message = Tag.render`
			<div class="bizproc-webhook__message" data-testid="${Text.encode(testId)}"></div>
		`;
		Dom.adjust(message, { text });

		return message;
	}

	#renderSection(
		caption: string,
		body: HTMLElement,
		testId: string,
		buildSummary: () => string,
	): HTMLElement
	{
		const summary = Tag.render`<span class="bizproc-webhook-section__summary"></span>`;
		const section = Tag.render`
			<details class="bizproc-webhook-section" data-testid="${Text.encode(testId)}">
				<summary class="bizproc-webhook-section__header" data-testid="${Text.encode(testId)}-header">
					<span class="bizproc-webhook-section__caption">${Text.encode(caption)}</span>
					${summary}
				</summary>
				<div class="bizproc-webhook-section__body">${body}</div>
			</details>
		`;

		const refresh = () => Dom.adjust(summary, { text: buildSummary() });
		Event.bind(section, 'input', refresh);
		Event.bind(section, 'change', refresh);
		refresh();

		return section;
	}

	#renderPairRow(options: ControlOptions, pair: Pair = {}): HTMLElement
	{
		const index = this.#rowIndex++;
		const setId = OutgoingWebHookActivityRenderer.#toTestId(options.fieldName);
		const removeButton = Tag.render`
			<span class="bizproc-webhook-pairs__remove" data-testid="bizproc-webhook-pairs-remove-${setId}">
				<span class="ui-icon-set --cross-m"></span>
			</span>
		`;
		const valueField = this.#renderEngineField(
			{
				Type: 'string',
				Name: options.valueColumnCaption ?? '',
				FieldName: `${options.fieldName}[value][${index}]`,
				Value: pair.VALUE ?? '',
				AllowSelection: true,
			},
			options,
		);

		const row = Tag.render`
			<div class="bizproc-webhook-pairs__row" data-testid="bizproc-webhook-pairs-row-${setId}">
				<div class="bizproc-webhook-pairs__cell">
					<input
						type="text"
						class="bizproc-webhook__input bizproc-webhook-pairs__name"
						data-testid="bizproc-webhook-pairs-name-${setId}"
						name="${Text.encode(`${options.fieldName}[name][${index}]`)}"
						value="${Text.encode(pair.NAME ?? '')}"
					>
				</div>
				<div class="bizproc-webhook-pairs__cell" data-testid="bizproc-webhook-pairs-value-${setId}">
					${valueField}
				</div>
				${removeButton}
			</div>
		`;

		Event.bind(removeButton, 'click', () => {
			const container = row.parentElement;
			Dom.remove(row);
			this.#notifyChange(container);
		});

		return row;
	}

	#notifyChange(node: ?HTMLElement): void
	{
		node?.dispatchEvent(new window.Event('change', { bubbles: true }));
	}

	#renderLabeledField(caption: string, control: HTMLElement): HTMLElement
	{
		return Tag.render`
			<div class="bizproc-webhook-fields__item">
				<div class="bizproc-webhook-fields__label">${Text.encode(caption)}</div>
				${control}
			</div>
		`;
	}

	#renderSelect(name: string, selectOptions: ?SelectOptions, value: mixed, testId: string): HTMLElement
	{
		const current = String(value ?? '');
		const select = Tag.render`
			<select
				class="bizproc-webhook__select"
				data-testid="${Text.encode(testId)}"
				name="${Text.encode(name ?? '')}"
			></select>
		`;

		Object.entries(selectOptions ?? {}).forEach(([optionValue, label]) => {
			Dom.append(
				Tag.render`
					<option value="${Text.encode(optionValue)}" ${optionValue === current ? 'selected' : ''}>
						${Text.encode(String(label))}
					</option>
				`,
				select,
			);
		});

		return select;
	}

	// The engine renders the field server-side, so every call would cost its own request: collected here
	// and flushed in one batch. The settings panel learns that the value cells of the tables have arrived
	// through whenControlsRendered().
	#renderEngineField(field: RenderableField, options: ControlOptions): HTMLElement
	{
		const container = Tag.render`<div class="bizproc-webhook__engine-field"></div>`;
		const fieldName = field.FieldName ?? '';

		this.#pendingFields.push({
			container,
			options,
			item: {
				controlId: fieldName,
				fieldName,
				value: field.Value ?? field.Default ?? '',
				property: field,
			},
		});

		if (!this.#isFlushScheduled)
		{
			this.#isFlushScheduled = true;
			queueMicrotask(() => this.#flushEngineFields());
		}

		return container;
	}

	/** The settings panel awaits it before it treats the form as rendered: the engine fills the fields asynchronously. */
	whenControlsRendered(): Promise<void>
	{
		this.#flushEngineFields();

		return Promise.all(this.#renderings).then(() => {});
	}

	destroy(): void
	{
		this.#renderFinishedHandlers.forEach((handler) => Event.EventEmitter.unsubscribe(RENDER_FINISHED_EVENT, handler));
		this.#renderFinishedHandlers.clear();
	}

	#whenNodesRendered(nodes: Array<HTMLElement>): Promise<void>
	{
		if (nodes.length === 0)
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const handler = () => {
				if (!nodes.every((node) => node.childElementCount > 0 || node.textContent !== '...'))
				{
					return;
				}

				Event.EventEmitter.unsubscribe(RENDER_FINISHED_EVENT, handler);
				this.#renderFinishedHandlers.delete(handler);
				resolve();
			};
			this.#renderFinishedHandlers.add(handler);
			Event.EventEmitter.subscribe(RENDER_FINISHED_EVENT, handler);
		});
	}

	#flushEngineFields(): void
	{
		this.#isFlushScheduled = false;

		const pending = this.#pendingFields;
		this.#pendingFields = [];
		if (pending.length === 0)
		{
			return;
		}

		const rendered = BX.Bizproc.FieldType.renderControlCollection(
			pending[0].options.documentType ?? [],
			pending.map(({ item }) => item),
			RENDER_MODE,
		);

		this.#renderings.push(
			this.#whenNodesRendered(pending.map(({ item }) => rendered[item.controlId]).filter(Boolean)),
		);

		pending.forEach(({ item, container, options }) => {
			const node = rendered[item.controlId];
			Dom.append(
				node ?? this.#renderMessage(options.fieldErrorCaption ?? '', 'bizproc-webhook-field-error'),
				container,
			);
		});
	}

	#getOptions(field: Field): ControlOptions
	{
		return field.property?.Options ?? {};
	}

	static #toTestId(fieldName: ?string): string
	{
		return String(fieldName ?? '').replaceAll('_', '-');
	}

	#toPairs(value: mixed): Array<Pair>
	{
		if (Type.isArray(value))
		{
			return value;
		}

		return Type.isPlainObject(value) ? Object.values(value) : [];
	}
}
