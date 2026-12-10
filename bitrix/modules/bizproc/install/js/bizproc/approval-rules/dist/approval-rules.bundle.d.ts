/* eslint-disable */
type ApprovalRulesOptions = {
	containerId: string;
	/** the document types the editor offers; the employee picks the one they write rules for */
	documentTypes?: DocumentTypeOption[];
	onClose?: (() => void) | null;
};

/**
 * A document type the rules may be written for. The editor signs none itself: the identifier is the
 * signed type the surface that opened the editor handed over, and the server takes no other.
 */
type DocumentTypeOption = {
	id: string;
	name: string;
};

declare namespace BX.Bizproc {
	/**
	 * The editor of the rules of automatic approval on the surface that opened it. The surface is the
	 * slider: the rules are settings of the employee opened from the list of their processes, so the list
	 * stays behind and no page of its own is needed.
	 */
	class ApprovalRules {
		/**
		 * @param options containerId names the node the editor is mounted into. A node that is not in the
		 *                document yet - the slider builds its content before showing it - is created here
		 *                and handed over by {@see getContainer}.
		 */
		constructor(options: ApprovalRulesOptions);
		mount(): void;
		/** The panel releases its content both on closing and on being replaced, so leaving twice is harmless. */
		unmount(): void;
		getContainer(): HTMLElement;
		/**
		 * The only entry the rest of the product needs: the editor of the own set of the current employee.
		 *
		 * @param documentTypes the types the surface that opens the editor offers to write rules for. They
		 *                      are signed by the server, and the editor signs none of its own.
		 */
		static open(documentTypes?: DocumentTypeOption[]): void;
	}
}
