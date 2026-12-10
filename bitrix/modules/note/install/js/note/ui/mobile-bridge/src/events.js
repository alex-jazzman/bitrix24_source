// The second and only other copy of the names of the bridge: the first lives in the shell, in
// `note/install/mobileapp/note/extensions/note/kb/src/const.js`. A third copy anywhere would let the
// two halves drift apart without a word.
export const NoteBridgeEvent = Object.freeze({
	// page -> shell
	PAGE_READY: 'note:page:ready',
	NAVIGATION_STATE: 'note:navigation:state',
	LINK_OPEN: 'note:link:open',
	FILE_OPEN: 'note:file:open',
	FILE_PICK: 'note:file:pick',
	FILE_TEXT_PICK: 'note:file:text:pick',
	// A file of any format of the article import, handed over in base64 parts.
	FILE_IMPORT_PICK: 'note:file:import:pick',
	FILE_UPLOAD_CANCEL: 'note:file:upload:cancel',
	SHEET_OPEN: 'note:sheet:open',
	SHEET_CLOSE: 'note:sheet:close',
	HEADER_SET: 'note:header:set',
	TOAST_SHOW: 'note:toast:show',
	CLIPBOARD_COPY: 'note:clipboard:copy',
	PEOPLE_PICK: 'note:people:pick',

	// shell -> page
	SHELL_SECRET: 'note:shell:secret',
	NAVIGATION_BACK: 'note:navigation:back',
	THEME: 'note:theme',
	FILE_PICKED: 'note:file:picked',
	FILE_TEXT_READING: 'note:file:text:reading',
	FILE_TEXT_PICKED: 'note:file:text:picked',
	FILE_IMPORT_READING: 'note:file:import:reading',
	FILE_IMPORT_CHUNK: 'note:file:import:chunk',
	FILE_IMPORT_PICKED: 'note:file:import:picked',
	FILE_UPLOAD_PROGRESS: 'note:file:upload:progress',
	FILE_UPLOAD_DONE: 'note:file:upload:done',
	FILE_UPLOAD_FAILED: 'note:file:upload:failed',
	SHELL_FEATURES: 'note:shell:features',
	SHEET_SELECT: 'note:sheet:select',
	SHEET_CLOSED: 'note:sheet:closed',
	HEADER_PRESS: 'note:header:press',
	TOAST_ACTION: 'note:toast:action',
	PEOPLE_PICKED: 'note:people:picked',
});

// Where the picker of `note:file:pick` takes files from (`sources`). A shell that does not know the field
// ignores it and offers every source.
export const NoteFilePickSource = Object.freeze({
	GALLERY: 'gallery',
	CAMERA: 'camera',
	FILES: 'files',
	DISK: 'disk',
});
