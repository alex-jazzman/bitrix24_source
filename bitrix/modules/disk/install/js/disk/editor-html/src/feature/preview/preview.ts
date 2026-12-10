import { type PresentationAdapter } from 'disk.document-header';

export type PreviewEditor = {
	setMode(mode: 'preview' | 'edit'): Promise<unknown>,
};

export class Preview implements PresentationAdapter
{
	#editor: PreviewEditor | null = null;
	#active = false;
	#listeners = new Set<(active: boolean) => void>();

	attach(editor: PreviewEditor | null): void
	{
		this.#editor = editor;
	}

	onMode = ({ mode }: { mode: string }): void => {
		if (this.#editor === null || !['preview', 'edit'].includes(mode))
		{
			return;
		}

		const active = mode === 'preview';
		if (this.#active !== active)
		{
			this.#active = active;
			this.#listeners.forEach((listener) => listener(active));
		}
	};

	enter(): void
	{
		void this.#editor?.setMode('preview').catch(() => {});
	}

	exit(): void
	{
		void this.#editor?.setMode('edit').catch(() => {});
	}

	isActive(): boolean
	{
		return this.#active;
	}

	subscribeToState(listener: (active: boolean) => void): () => void
	{
		this.#listeners.add(listener);

		return () => this.#listeners.delete(listener);
	}

	dispose(): void
	{
		this.#editor = null;
		this.#active = false;
		this.#listeners.clear();
	}
}
