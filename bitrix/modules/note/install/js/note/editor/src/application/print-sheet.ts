import { Event } from 'main.core';
import { numberCodeLinesForPrint } from './print-code-lines.ts';
import { fitTablesForPrint } from './print-table-fit.ts';
import { captureVideoFrames } from './print-video-frames.ts';
import { isInCollapsedSection } from '../utils/collapsed-section.ts';

export type PrintSheetStep = (root: Element) => () => void;

export type PrintSheetOptions = Readonly<{
	getRoot: () => Element | null;
	steps?: ReadonlyArray<PrintSheetStep>;
}>;

const isPrinted = (element: Element): boolean => !isInCollapsedSection(element);

const DEFAULT_STEPS: ReadonlyArray<PrintSheetStep> = [
	(root: Element) => captureVideoFrames(root, { isPrinted }),
	(root: Element) => numberCodeLinesForPrint(root, { isPrinted }),
	(root: Element) => fitTablesForPrint(root, { isPrinted }),
];

// What the sheet shows unlike the screen is built right before the print and taken down after it. It is taken
// down on afterprint only: Safari returns from window.print before the dialog closes.
export class PrintSheet
{
	#getRoot: () => Element | null;
	#steps: ReadonlyArray<PrintSheetStep>;
	#releases: Array<() => void> = [];
	// Set by a build for the print about to start: window.print fires beforeprint before this task ends, and the
	// sheet need not be built twice. Past the task the sheet is built afresh, as for Ctrl+P.
	#isBuiltForPrint: boolean = false;

	constructor(options: PrintSheetOptions)
	{
		this.#getRoot = options.getRoot;
		this.#steps = options.steps ?? DEFAULT_STEPS;
	}

	start(): void
	{
		Event.bind(window, 'beforeprint', this.#handleBeforePrint);
		Event.bind(window, 'afterprint', this.#handleAfterPrint);
	}

	stop(): void
	{
		Event.unbind(window, 'beforeprint', this.#handleBeforePrint);
		Event.unbind(window, 'afterprint', this.#handleAfterPrint);
		this.release();
	}

	build(): void
	{
		this.#build();
		this.#isBuiltForPrint = true;
		queueMicrotask(() => {
			this.#isBuiltForPrint = false;
		});
	}

	#build(): void
	{
		this.release();

		const root = this.#getRoot();
		if (!root?.isConnected)
		{
			return;
		}

		this.#steps.forEach((step) => {
			try
			{
				this.#releases.push(step(root));
			}
			catch
			{
				// A step that fails leaves its part of the sheet as the screen shows it.
			}
		});
	}

	release(): void
	{
		const releases = this.#releases.reverse();
		this.#releases = [];
		releases.forEach((release) => {
			try
			{
				release();
			}
			catch
			{
				// The rest of the sheet is still taken down.
			}
		});
	}

	#handleBeforePrint = (): void => {
		if (!this.#isBuiltForPrint)
		{
			this.#build();
		}
	};

	#handleAfterPrint = (): void => {
		this.release();
	};
}
