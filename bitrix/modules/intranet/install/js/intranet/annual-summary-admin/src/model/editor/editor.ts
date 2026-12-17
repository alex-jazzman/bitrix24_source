export type EditorField = {
	code: string,
	label: string,
	value: number | null,
	min: number,
	max: number,
	unit: 'count' | 'month' | 'minutes',
};

export type EditorData = {
	user: { id: number, name: string },
	fields: EditorField[],
};

export type EditorState = {
	status: 'closed' | 'loading' | 'ready' | 'saving' | 'error',
	data: EditorData | null,
	values: Record<string, string>,
	error: 'load' | 'save' | null,
};

type Listener = (state: EditorState) => void;

export class Editor
{
	#state: EditorState = { status: 'closed', data: null, values: {}, error: null };
	#listeners = new Set<Listener>();

	getState(): EditorState
	{
		return this.#state;
	}

	subscribe(listener: Listener): () => void
	{
		this.#listeners.add(listener);

		return () => this.#listeners.delete(listener);
	}

	setState(state: EditorState): void
	{
		this.#state = state;
		this.#listeners.forEach((listener) => listener(state));
	}

	setValue(code: string, value: string): void
	{
		this.#state.values[code] = value;
	}
}
