import { markShown } from '../infrastructure/service/mark-shown';

type SummaryViewer = {
	show(): void;
	close(): void;
	subscribe(eventName: string, callback: () => void): void;
};

const markedViewers = new WeakSet<SummaryViewer>();

export function markAnnualSummaryOnShow(viewer: SummaryViewer): void
{
	if (markedViewers.has(viewer))
	{
		return;
	}

	markedViewers.add(viewer);
	let shown = false;
	viewer.subscribe('onShow', () => {
		if (shown)
		{
			return;
		}

		shown = true;
		void markShown().catch(console.error);
	});
	viewer.subscribe('onClose', () => {
		shown = false;
	});
}
