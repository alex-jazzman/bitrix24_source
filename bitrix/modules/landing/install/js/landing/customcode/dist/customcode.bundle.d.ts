/* eslint-disable */
type CustomCodeMode = 'block' | 'fullpage';

type CustomCodeSource = {
	source: string;
	mode: CustomCodeMode;
	version: number;
};

declare namespace BX.Landing {
	/**
	 * Mounts the source of a custom code block into a sandboxed frame.
	 *
	 * The server prints the source as a JSON payload and never as markup or as a frame attribute.
	 * The frame has no allow-same-origin, so its document gets an opaque origin: the untrusted code
	 * reaches neither the portal document, nor its cookies, nor its REST. The public page and the
	 * editor get the same output, so the frame is the only place where the source is executed.
	 *
	 * Everything that comes back from the frame arrives as a message of the bridge and is used as
	 * data only: the height of the frame, a console record of an error, a validated navigation and
	 * the outline of a selected fragment.
	 */
	class CustomCodeBlock {
		static mountAll(root?: Document | HTMLElement): void;
		/**
		 * Releases blocks whose container has left the document: a reloaded block is a new container,
		 * and the mount of the previous one has to take its message listener away with it.
		 */
		static releaseDetached(): void;
		static destroyAll(): void;
		/**
		 * A carrier given to another editor is never mounted here, whatever it holds.
		 */
		static isExternal(container: HTMLElement): boolean;
		static readPayload(container: HTMLElement): CustomCodeSource | null;
		constructor(container: HTMLElement, payload: CustomCodeSource);
		mount(): void;
		destroy(): void;
		isConnected(): boolean;
		getBlockId(): number;
		getFrame(): HTMLIFrameElement | null;
	}
}
