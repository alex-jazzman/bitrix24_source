import { Editor, type EditorState } from '../../model/editor/editor';
import { MetricEditorService } from '../../infrastructure/service/metric-editor/metric-editor';

export class EditMetrics
{
	#model = new Editor();
	#service = new MetricEditorService();
	#requestId = 0;
	#onSaved: (userId: number) => void;

	constructor(onSaved: (userId: number) => void)
	{
		this.#onSaved = onSaved;
	}

	subscribe(listener: (state: EditorState) => void): () => void
	{
		return this.#model.subscribe(listener);
	}

	async open(userId: number): Promise<void>
	{
		if (!Number.isSafeInteger(userId) || userId <= 0)
		{
			throw new TypeError('A positive user ID is required.');
		}

		const requestId = ++this.#requestId;
		this.#model.setState({ status: 'loading', data: null, values: {}, error: null });
		try
		{
			const data = await this.#service.load(userId);
			if (requestId === this.#requestId)
			{
				const values = Object.fromEntries(data.fields.map((field) => [field.code, String(field.value ?? '')]));
				this.#model.setState({ status: 'ready', data, values, error: null });
			}
		}
		catch
		{
			if (requestId === this.#requestId)
			{
				this.#model.setState({ status: 'error', data: null, values: {}, error: 'load' });
			}
		}
	}

	setValue(code: string, value: string): void
	{
		const state = this.#model.getState();
		if (state.data && state.status !== 'saving' && state.data.fields.some((field) => field.code === code))
		{
			this.#model.setValue(code, value);
		}
	}

	generate(): void
	{
		const state = this.#model.getState();
		if (!state.data || state.status === 'saving')
		{
			return;
		}

		const values = Object.fromEntries(state.data.fields.map((field) => {
			const value = field.unit === 'month' ? Math.floor(Math.random() * 12) + 1 : Math.floor(Math.random() * 10001);

			return [field.code, String(value)];
		}));
		this.#model.setState({ ...state, status: 'ready', values, error: null });
	}

	async save(): Promise<void>
	{
		const state = this.#model.getState();
		if (!state.data || state.status === 'saving')
		{
			return;
		}

		const userId = state.data.user.id;
		const requestId = ++this.#requestId;
		const values = Object.fromEntries(Object.entries(state.values).filter(([, value]) => value !== ''));
		this.#model.setState({ ...state, status: 'saving', error: null });
		try
		{
			await this.#service.save(userId, values);
		}
		catch
		{
			if (requestId === this.#requestId)
			{
				this.#model.setState({ ...state, status: 'error', error: 'save' });
			}

			return;
		}

		if (requestId === this.#requestId)
		{
			this.close();
			this.#onSaved(userId);
		}
	}

	close(): void
	{
		this.#requestId++;
		this.#model.setState({ status: 'closed', data: null, values: {}, error: null });
	}
}
