import { FileAssetNodeFactory } from './base';
import { VideoAttachmentNodeViewComponent } from '../../components/nodes/video-attachment';

export const Video = FileAssetNodeFactory.createNode({
	name: 'video',
	dataType: 'videoAttachment',
	className: 'note-editor-video-attachment',
	assetType: 'video',
	defaultNameMessage: 'NOTE_EDITOR_FILE_ATTACHMENT_UNTITLED',
	defaultTypeMessage: 'NOTE_EDITOR_FILE_ATTACHMENT_TYPE_VIDEO',
	nodeViewComponent: VideoAttachmentNodeViewComponent,
	commandName: 'setVideo',
	parseHTMLTags: [
		'div[data-type="videoAttachment"]',
		'video[src]',
	],
	extraAttrs: {
		src: {
			default: null,
		},
		controls: {
			default: true,
		},
		// Pixel size of the video as the uploading client read it: reserves the player's place before
		// the metadata loads. Never in markdown or HTML, and absent from old videos.
		naturalWidth: {
			default: null,
			rendered: false,
		},
		naturalHeight: {
			default: null,
			rendered: false,
		},
	},
	resizable: true,
});
