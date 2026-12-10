type UploadTaskError = {
	code: string | number | UploadErrorCodeType,
	message: string,
};

// what the sender reports of a failed chunk request: the rejection of the transport, see FileDataSenderResponse,
// or the error of the sender, see FileDataSenderError; nothing in it is trusted to have the expected type
type UploadChunkFailure = {
	xhr?: unknown,
	errors?: unknown,
	code?: unknown,
	message?: unknown,
};

// an error of the response as the server sent it: nothing in it is trusted to have the expected type
type UploadServerErrorSource = {
	code: string | number,
	message?: unknown,
	type?: unknown,
	system?: unknown,
	description?: unknown,
	customData?: {
		infoHelperCode?: unknown,
	},
};

// the fields of a server error the clients of the uploader read, each one is present only with its own type
type UploadTaskServerError = {
	code: string | number,
	message: string,
	// 'file-uploader' for an error of the file uploader of ui
	type?: string,
	// true for a technical error, its message is not shown to the user
	system?: boolean,
	description?: string,
	customData?: {
		infoHelperCode: string,
	},
};

// an error of the response, without any data of the transport
type UploadTaskResponseError = {
	status: 'error',
	errors: Array<UploadTaskServerError>,
};

type UploadTaskFailedPayload = {
	error: UploadTaskError | UploadTaskResponseError,
	// added by the task to every event it emits
	file?: {
		attachToEntityController?: unknown,
		params?: Record<string, unknown>,
		folderId?: number,
		controller?: string,
		controllerOptions?: unknown,
	},
};
