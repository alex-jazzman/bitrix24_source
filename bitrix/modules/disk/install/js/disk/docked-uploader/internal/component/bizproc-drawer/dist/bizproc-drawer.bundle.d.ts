/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
		/** Flat collected set keyed by the composite id `bizproc{templateId}_{paramId}` (API-05). */
		type BizProcCollectedParams = Record<string, unknown>;

		/**
		 * Imperative handle over an open collection drawer. `waitForContinue` resolves the
		 * collected flat set when the user continues, or null when the drawer is declined (Back /
		 * close / overlay); a fresh promise per call drives the server validate-retry loop.
		 */
		type BizProcDrawerHandle = {
			waitForContinue: () => Promise<BizProcCollectedParams | null>;
			showErrors: (errors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[]) => void;
			close: () => void;
		};

		/**
		 * Own blocking drawer that collects the required autostart BizProc parameters before the
		 * deferred commit (SC-012, macet bizproc.bxml). Field controls are rendered by the same
		 * surface automation uses (BX.Bizproc.FieldType) and named by the composite id, so the
		 * collected flat set flows unpacked into API-03 / API-01. Validity is the server's verdict
		 * (API-03): Continue always submits, and server errors are highlighted in place.
		 *
		 * The slider shell (ui.sidepanel) is opened by `open()`; the content build, field render
		 * and value extraction stay independent of it so they can be exercised without a slider.
		 */
		class BizProcDrawer {
			constructor(descriptors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.AutoStartParameters, values?: BizProcCollectedParams);
			getContentNode(): HTMLElement;
			open(): void;
			close(): void;
			waitForContinue(): Promise<BizProcCollectedParams | null>;
			renderFields(): Promise<void>;
			collectValues(): BizProcCollectedParams;
			showErrors(errors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[]): void;
			submit(): void;
		}

		/**
		 * Opens the collection drawer and returns the imperative handle the collector uses. The
		 * gate drives it: awaits Continue, feeds server errors back through showErrors, and closes
		 * it once the set is valid or the user declines. `values` is the set in force, passed by
		 * `Change parameters` so the same drawer opens on the current values (AC-078).
		 */
		function openBizProcDrawer(descriptors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.AutoStartParameters, values?: BizProcCollectedParams): BizProcDrawerHandle;
	}
}

export {};
