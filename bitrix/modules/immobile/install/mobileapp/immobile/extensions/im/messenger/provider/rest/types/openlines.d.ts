declare type OpenlineActiveLine = {
	id: number,
	name: string,
};

declare type OpenlineActiveLinesStatus = 'loaded' | 'denied' | 'failed';

declare type OpenlineActiveLinesResult = {
	status: OpenlineActiveLinesStatus,
	lines: Array<OpenlineActiveLine>,
};
