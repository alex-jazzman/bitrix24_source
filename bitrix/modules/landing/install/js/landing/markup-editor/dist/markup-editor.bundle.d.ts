/* eslint-disable */
type MarkupEditorOptions = {
	container: HTMLElement;
	landingId: number;
	entry: string;
	siteUrl: string;
};

declare namespace BX.Landing {
	/**
	 * Mounts the retouch editor of visualeditor into the carrier of a markup page in place of the sandbox
	 * frame of landing.customcode. Works in the preview document only: there the Env of landing carries
	 * the markupEditor option, which the backend sets for a custom page the user may edit; in that mode
	 * the backend prints the carrier without the payload of its source, so no sandbox frame is mounted.
	 */
	class MarkupEditor {
		static boot(doc?: Document): MarkupEditor | null;
		constructor(options: MarkupEditorOptions);
		mount(): void;
		getEditor(): unknown;
		isMounted(): boolean;
		isLoading(): boolean;
		destroy(): void;
	}
}
