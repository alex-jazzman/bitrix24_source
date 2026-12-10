import { DocumentTocController } from './document-toc-controller.ts';
import { type TocItem } from '../utils/document-toc.ts';
import { type HeadingEntry } from '../utils/heading-slug';

export type MobileTocSourceOptions = {
	subscribeHeadings: (listener: (entries: HeadingEntry[]) => void) => () => void,
	getEditorRoot: () => HTMLElement | null,
	onChange: (items: TocItem[], current: number) => void,
};

export type MobileTocSource = {
	pin(slug: string): void,
	destroy(): void,
};

// The sections of the open article on the phone, with nothing drawn: the same rule as the column of the wide
// layout, followed over the window in a mobile browser. A failure takes the sections away, as it does the column.
export function createMobileTocSource(options: MobileTocSourceOptions): MobileTocSource
{
	let items: TocItem[] = [];
	let current = -1;

	const controller = new DocumentTocController({
		subscribeHeadings: options.subscribeHeadings,
		getEditorRoot: options.getEditorRoot,
		onItems: (next: TocItem[]) => {
			items = next;
			options.onChange(items, current);
		},
		onCurrent: (index: number) => {
			current = index;
			options.onChange(items, current);
		},
		onViewport: () => {},
		onFailure: () => {
			items = [];
			current = -1;
			options.onChange(items, current);
		},
		useViewport: true,
	});
	controller.start();

	return {
		pin: (slug: string) => controller.pin(slug),
		destroy: () => controller.destroy(),
	};
}
