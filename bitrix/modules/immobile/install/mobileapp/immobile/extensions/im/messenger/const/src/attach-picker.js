/**
 * @module im/messenger/const/attach-picker
 */
jn.define('im/messenger/const/attach-picker', (require, exports, module) => {
	const AttachPickerId = Object.freeze({
		camera: 'camera',
		mediateka: 'mediateka',
		disk: 'disk',
		files: 'files',
		task: 'task',
		meeting: 'meeting',
		checkIn: 'checkin',
		vote: 'vote',
		contact: 'contact',
	});

	module.exports = {
		AttachPickerId,
	};
});
