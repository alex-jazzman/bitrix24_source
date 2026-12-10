/**
 * @module tasks/ui/avatars/project-avatar/src/providers/redux
 */
jn.define('tasks/ui/avatars/project-avatar/src/providers/redux', (require, exports, module) => {
	const { connect } = require('statemanager/redux/connect');
	const { selectGroupById } = require('tasks/statemanager/redux/slices/groups');
	const { AvatarEntityType, AvatarShape } = require('ui-system/blocks/avatar');

	const mapStateToProps = (state, props) => {
		const {
			id: projectId,
			name: projectName,
			uri: projectUri,
		} = props;

		let { entityType, shape } = props;

		// the groups slice keeps the preview as resizedImage100, and a group taken from the entity
		// selector has image only: the users slice name avatarSize100 does not exist here
		const {
			resizedImage100,
			image,
			isCollab = false,
			isExtranet = false,
			name,
		} = selectGroupById(state, Number(projectId)) || {};

		if (entityType)
		{
			entityType = AvatarEntityType.resolveType(entityType);
		}
		else
		{
			if (isExtranet)
			{
				entityType = AvatarEntityType.EXTRANET;
			}

			if (isCollab)
			{
				entityType = AvatarEntityType.COLLAB;
				shape = AvatarShape.HEXAGON;
			}
		}

		return {
			...props,
			shape,
			entityType,
			uri: resizedImage100 || image || projectUri,
			name: name || projectName,
		};
	};

	module.exports = {
		reduxConnect: connect(mapStateToProps),
	};
});
