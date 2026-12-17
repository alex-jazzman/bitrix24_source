export type ResourcesManagerOptions = {
	target: HTMLElement,
	selectedIds: number[],
	onUpdateResourceIds: (number[]) => void,
	onClose: (number[]) => void | null,
}
