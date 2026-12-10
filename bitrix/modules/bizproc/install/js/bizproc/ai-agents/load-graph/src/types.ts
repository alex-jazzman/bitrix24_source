export type LoadPoint = {
	start: number;
	value: number | null;
	absolute?: number | null;
};

export type LoadSnapshot = {
	intervalMs: number;
	closed: LoadPoint[];
	open: LoadPoint | null;
	isDemo: boolean;
};

export type LoadEvent =
	| { type: 'snapshot'; snapshot: LoadSnapshot }
	| { type: 'progress'; start: number; value: number | null }
	| { type: 'close'; point: LoadPoint; nextOpenStart: number }
	| { type: 'revise'; points: LoadPoint[] };

export interface LoadSource
{
	requestWindow(count: number): void;
	subscribe(listener: (event: LoadEvent) => void): () => void;
	pause(): void;
	resume(): void;
	destroy(): void;
}

export type LoadGraphClientConfig = {
	source: string;
	isDemo: boolean;
	intervalMs: number;
};
