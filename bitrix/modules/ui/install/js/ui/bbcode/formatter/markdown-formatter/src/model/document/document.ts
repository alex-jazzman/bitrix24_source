export type DocumentNode = {
	index: number;
	multiline: boolean;
	containsBlock: boolean;
	style: number;
	content: { text: string };
	start: number;
	end: number;
	name: string;
	text: string;
	value: string;
	attributes: ReadonlyArray<readonly [string, string]>;
	void: boolean;
	children: DocumentNode[];
};

export type TextRun = { text: string; style: number; node: DocumentNode; raw?: boolean; link?: boolean; code?: string };
