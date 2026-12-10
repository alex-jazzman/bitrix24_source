/* eslint-disable */
type SigningMethodType = 'ukep' | 'goskey';

type ProcessingMethodType = 'sign' | 'review' | 'auto';

type SigningMethodSelectorOptions = {
	onChange?: (processingMethod: ProcessingMethodType) => void;
};

declare namespace BX.Sign.V2.B2e {
	const SigningMethod: Readonly<Record<string, SigningMethodType>>;

	const ProcessingMethod: Readonly<Record<string, ProcessingMethodType>>;

	/**
	 * How the company representative processes the document: one of the signing methods or, for a template
	 * of an employee, a review without a signature or automatic acceptance. The signing part of the list is
	 * offered only when the server says the head signing is available for the selected company and provider,
	 * the non-signing part only when the server offers it for the template. A saved non-signing method the
	 * server no longer offers is shown read-only instead of being silently replaced by a signature.
	 */
	class SigningMethodSelector {
		constructor(options?: SigningMethodSelectorOptions);
		getLayout(): HTMLElement;
		setAvailable(available: boolean): void;
		isAvailable(): boolean;
		setProcessingMethods(methods: Array<string>): void;
		setSavedProcessingMethod(method: string | null): void;
		getSelectedProcessingMethod(): ProcessingMethodType;
		getSelectedSigningMethod(): SigningMethodType | null;
		/**
		 * @deprecated Use getSelectedSigningMethod()
		 */
		getSelectedMethod(): SigningMethodType | null;
		setSelectedMethod(method: string | null): void;
	}
}
