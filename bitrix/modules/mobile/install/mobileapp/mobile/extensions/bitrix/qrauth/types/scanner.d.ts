type QRCodeScannerProps = {
	// the widget the scanner is shown in: it closes after the authorization or on decline
	ui: LayoutWidget;
	redirectUrl?: string;
	// the code is already scanned outside: the scanner asks to accept the authorization by it instead of the camera
	external?: boolean;
	// the scanned code of the external authorization
	url?: string | null;
	analyticsSection?: string;
	onsuccess?: () => void;
};

type QRCodeScannerState = {
	external: boolean;
	// the external authorization is accepted
	accepted?: boolean;
};
