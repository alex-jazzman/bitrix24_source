const placeholderExtensions = Object.freeze(['docx']);
// The order is shown to the user: the upload area lists these formats as it is. Text documents come
// first because only they carry symbolic codes, so the format that decides the filling mode is read
// before the rest.
const mixedExtensions = Object.freeze(['docx', 'doc', 'jpeg', 'jpg', 'png', 'pdf', 'rtf', 'odt']);

export function getAllowedReplaceExtensions(
	isPlaceholderDocument: boolean,
	autoDetectType: boolean = false,
): string[]
{
	return isPlaceholderDocument && !autoDetectType ? [...placeholderExtensions] : [...mixedExtensions];
}
