export type EditorSessionState = {
	sessionHash: string,
	globalContentVersion: number,
	expiresAt: string,
	status: 'active' | 'expired',
};

export class EditorSession
{
	#state: EditorSessionState;
	#contentBase64: string;

	constructor(state: EditorSessionState, contentBase64: string)
	{
		this.#state = { ...state };
		this.#contentBase64 = contentBase64;
	}

	get state(): EditorSessionState
	{
		return { ...this.#state };
	}

	get contentBase64(): string
	{
		return this.#contentBase64;
	}

	update(state: EditorSessionState, contentBase64?: string): void
	{
		this.#state = { ...state };
		if (contentBase64 !== undefined)
		{
			this.#contentBase64 = contentBase64;
		}
	}
}
