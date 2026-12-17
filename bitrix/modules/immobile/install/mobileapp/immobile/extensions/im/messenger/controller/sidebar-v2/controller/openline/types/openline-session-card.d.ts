declare type SidebarOpenlineSessionRowId = 'status' | 'operator' | 'line' | 'source';

declare type SidebarOpenlineSessionRow = {
	id: SidebarOpenlineSessionRowId,
	titleLocKey: string,
	titleLocReplacements: Record<string, string> | null,
	valueLocKey: string | null,
	value: string,
};
