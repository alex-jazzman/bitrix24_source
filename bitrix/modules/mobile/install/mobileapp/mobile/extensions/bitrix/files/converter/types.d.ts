export type FileConverterResizeParams = {
	width: number;
	height: number;
	url: string;
	isVideo?: boolean;
	quality?: number;
};

export type FileConverterProgress = Readonly<{
	id: string;
	percent: number;
}>;

export type FileConverterOptions = {
	converter?: {
		setListener(listener: (...args:
			| [event: 'onSuccess', data: { id: string; path: string }]
			| [event: 'onFailed', data: { id: string }]
		) => void): void;
		on(event: 'CONVERTER_PROGRESS', listener: (progress: FileConverterProgress) => void): void;
		off(event: 'CONVERTER_PROGRESS', listener: (progress: FileConverterProgress) => void): void;
		resize(taskId: string, params: FileConverterResizeParams): void;
		cancel(taskId: string): void;
	};
	feature?: {
		getVersion(name: string): number;
	};
};

export type FileConverterOperation = {
	withProgress: boolean;
	onProgress?: (progress: FileConverterProgress) => void;
	resolve: (path: string) => void;
	reject: (reason?: unknown) => void;
};
