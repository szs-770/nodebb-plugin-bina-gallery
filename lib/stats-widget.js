'use strict';

/*
 * "Gallery Stats" widget: the gallery's main numbers (creations, creators, likes, views) in the same
 * four cards the forum's own "Forum Stats" widget uses (nodebb-widget-essentials), so it can sit
 * right under it on the home page. Counted over the creations that are visible: the first posts of
 * the non-deleted topics of the gallery category. Cached for a minute, it is shown on every home
 * page view.
 */

const nodebb = require.main;
const benchpressjs = nodebb.require('benchpressjs');
const utils = nodebb.require('./src/utils');
const db = nodebb.require('./src/database');
const topics = nodebb.require('./src/topics');
const posts = nodebb.require('./src/posts');
const privileges = nodebb.require('./src/privileges');

const TTL = 60 * 1000;
let cache = { at: 0, cid: 0, data: null };

const TEMPLATE = `
<div class="forum-stats gallery-stats mb-3">
	<a href="{relative_path}/gallery" class="d-inline-flex align-items-center gap-2 mb-2 fw-semibold text-reset text-decoration-none">
		<i class="fa fa-fw fa-images text-primary"></i>
		<span>מהגלריה</span>
	</a>
	<div class="d-flex flex-wrap gap-4">
		<div class="d-flex flex-1 gap-4">
			<div class="flex-1">
				<div class="stats-card text-center {statsClass}">
					<h4 class="stats" title="{creations}">{creations}</h4>
					<span class="text-secondary">יצירות</span>
				</div>
			</div>
			<div class="flex-1">
				<div class="stats-card text-center {statsClass}">
					<h4 class="stats" title="{creators}">{creators}</h4>
					<span class="text-secondary">יוצרים</span>
				</div>
			</div>
		</div>
		<div class="d-flex flex-1 gap-4">
			<div class="flex-1">
				<div class="stats-card text-center {statsClass}">
					<h4 class="stats" title="{likes}">{likes}</h4>
					<span class="text-secondary">לייקים</span>
				</div>
			</div>
			<div class="flex-1">
				<div class="stats-card text-center {statsClass}">
					<h4 class="stats" title="{views}">{views}</h4>
					<span class="text-secondary">צפיות</span>
				</div>
			</div>
		</div>
	</div>
</div>`;

async function compute(cid) {
	const tids = await db.getSortedSetRange(`cid:${cid}:tids`, 0, -1);
	const list = (await topics.getTopicsFields(tids, ['uid', 'mainPid', 'deleted', 'viewcount']))
		.filter(t => t && t.mainPid && parseInt(t.deleted, 10) !== 1);
	const votes = await posts.getPostsFields(list.map(t => t.mainPid), ['upvotes']);
	return {
		creations: list.length,
		creators: new Set(list.map(t => String(t.uid))).size,
		likes: votes.reduce((sum, p) => sum + (parseInt(p.upvotes, 10) || 0), 0),
		views: list.reduce((sum, t) => sum + (parseInt(t.viewcount, 10) || 0), 0),
	};
}

exports.define = async function (widgets, app) {
	widgets.push({
		widget: 'bina-gallery-stats',
		name: 'Gallery Stats',
		description: 'Creations, creators, likes and views of the Bina Top gallery.',
		content: await app.renderAsync('admin/partials/widgets/bina-gallery-stats', {}),
	});
	return widgets;
};

exports.render = async function (widget, cid) {
	if (!cid || !await privileges.categories.can('topics:read', cid, widget.uid)) {
		return null;
	}
	if (!cache.data || cache.cid !== cid || Date.now() - cache.at > TTL) {
		cache = { at: Date.now(), cid, data: await compute(cid) };
	}
	const { creations, creators, likes, views } = cache.data;
	widget.html = await benchpressjs.compileRender(TEMPLATE, {
		relative_path: nodebb.require('nconf').get('relative_path') || '',
		statsClass: (widget.data && widget.data.statsClass) || '',
		creations: utils.makeNumberHumanReadable(creations),
		creators: utils.makeNumberHumanReadable(creators),
		likes: utils.makeNumberHumanReadable(likes),
		views: utils.makeNumberHumanReadable(views),
	});
	return widget;
};
