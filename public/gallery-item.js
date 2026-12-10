'use strict';

// The page of one creation: /gallery/:tid
define('forum/gallery-item', ['api', 'alerts', 'helpers'], function (api, alerts, helpers) {
	const Item = {};
	const PROMPT_COLLAPSED = 220; // px

	Item.init = function () {
		const root = $('.bina-creation');
		const data = ajaxify.data;
		const tid = String(data.tid);

		renderPrompt(root, data.prompt || '');
		setBackdrop(root.find('.bgc-backdrop'), root.find('.bgc-image img').attr('src'));
		renderComments(root, tid, data.comments || []);
		scrollToHashComment(root);

		root.on('click', '.bgc-like', function () { toggleLike($(this)); });
		root.on('click', '.bgc-react', function () { toggleReaction(root, tid, $(this)); });
		root.on('click', '.bgc-follow', function () { toggleFollow($(this)); });
		root.on('click', '.bgc-copy', () => copy(data.prompt || '', 'הפרומפט הועתק.'));
		root.on('click', '.bgc-copy-link', () => copy(`${window.location.origin}${config.relative_path}/gallery/${tid}`, 'הקישור הועתק.'));
		root.on('click', '.bgc-comment__copy', function () {
			const pid = $(this).closest('.bgc-comment').attr('data-pid');
			copy(`${window.location.origin}${config.relative_path}/gallery/${tid}#comment-${pid}`, 'הקישור לתגובה הועתק.');
		});
		root.on('click', '.bgc-comment__edit', function () {
			const li = $(this).closest('.bgc-comment');
			openCommentEdit(root, tid, li, li.attr('data-pid'));
		});

		// Double-click (mouse) or double-tap (touch) on the creation image likes it (topic 360).
		// Only adds a like, never removes one, matching the lightbox behaviour.
		let lastTap = 0;
		const likeByGesture = () => {
			if (!app.user.uid) {
				return ajaxify.go('login');
			}
			const burst = root.find('.bgc-burst').removeClass('is-on');
			if (burst.length) {
				void burst[0].offsetWidth; // restart the animation
				burst.addClass('is-on');
			}
			const btn = root.find('.bgc-like');
			if (btn.length && btn.attr('data-upvoted') !== 'true') {
				toggleLike(btn);
			}
		};
		root.on('dblclick', '.bgc-image img', (e) => {
			e.preventDefault();
			likeByGesture();
		});
		root.on('touchend', '.bgc-image img', (e) => {
			if (e.originalEvent.changedTouches.length !== 1 || e.originalEvent.touches.length) {
				return;
			}
			const now = Date.now();
			if (now - lastTap < 300) {
				e.preventDefault(); // no zoom / synthetic dblclick
				lastTap = 0;
				likeByGesture();
			} else {
				lastTap = now;
			}
		});
		// The gallery's own edit window (public/upload.js); posts it cannot read open in the composer
		root.on('click', '.bgc-edit', async () => {
			const [upload] = await app.require(['bina-gallery-upload']);
			upload.edit({ pid: data.pid, title: data.title, image: data.image, activeChallenge: data.activeChallengeTitle || '' });
		});
		// "My version" (remix): opens the upload window pre-filled with this creation's prompt & styles
		root.on('click', '.bgc-remix', async function () {
			const btn = $(this);
			const [upload] = await app.require(['bina-gallery-upload']);
			upload.open({
				cid: parseInt(btn.attr('data-cid'), 10),
				willQueue: btn.attr('data-will-queue') === 'true',
				lastUsage: btn.attr('data-last-usage') || '',
				activeChallenge: btn.attr('data-challenge') || '',
				remix: {
					tid: parseInt(data.tid, 10),
					title: root.find('.bgc-title').text().trim(),
					author: root.find('.bgc-author__name').text().trim(),
					thumb: root.find('.bgc-image img').attr('src') || '',
					prompt: data.prompt || '',
					styles: Array.isArray(data.rawStyles) ? data.rawStyles : [],
				},
			});
		});
		root.on('click', '.bgc-prompt__more', function () {
			root.find('.bgc-prompt').addClass('is-open');
			$(this).prop('hidden', true);
		});
		root.on('submit', '.bgc-reply', function (e) {
			e.preventDefault();
			sendReply(root, tid, $(this));
		});
		// Ctrl+Enter (⌘+Enter on Mac) sends, like the forum's composer
		root.on('keydown', '.bgc-reply textarea', function (e) {
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				$(this).closest('form').trigger('submit');
			}
		});

		// Arrow keys move between creations (not while typing)
		$(document).off('keydown.binaCreation').on('keydown.binaCreation', (e) => {
			if (e.altKey || e.ctrlKey || e.metaKey || $(e.target).is('input, textarea, select, [contenteditable]') ||
				$('.modal.show, .composer.reply').length) {
				return;
			}
			const link = e.key === 'ArrowRight' ? root.find('.bgc-nav--newer') :
				e.key === 'ArrowLeft' ? root.find('.bgc-nav--older') : null;
			if (link && link.length) {
				ajaxify.go(link.attr('href').replace(new RegExp(`^${config.relative_path}/`), ''));
			}
		});

		// Live updates: a new comment, or an edit of the creation itself.
		// Edits are sent to the topic's room, like on the topic page.
		app.enterRoom(`topic_${tid}`);
		const onNewPost = (payload) => {
			const post = payload && payload.posts && payload.posts[0];
			if (post && String(post.tid) === tid) {
				reloadComments(root, tid);
			}
		};
		const onEdited = (payload) => {
			const editedPost = payload && payload.post;
			if (!editedPost) {
				return;
			}
			if (String(editedPost.pid) === String(data.pid)) {
				ajaxify.refresh();
			} else if (String(editedPost.tid) === tid || root.find(`.bgc-comment[data-pid="${editedPost.pid}"]`).length) {
				reloadComments(root, tid);
			}
		};
		socket.on('event:new_post', onNewPost);
		socket.on('event:post_edited', onEdited);
		$(window).one('action:ajaxify.start', () => {
			socket.removeListener('event:new_post', onNewPost);
			socket.removeListener('event:post_edited', onEdited);
			$(document).off('keydown.binaCreation');
		});
	};

	// A blurred copy of the picture fills the empty sides of tall (or wide) pictures, instead of
	// plain black (topic 360). Set from script so the URL is quoted safely.
	function setBackdrop(el, src) {
		if (el.length && src) {
			el.css('background-image', `url(${JSON.stringify(src)})`);
		}
	}

	function renderPrompt(root, prompt) {
		const box = root.find('.bgc-prompt__text');
		if (!box.length) {
			return;
		}
		box.text(prompt);
		if (box[0].scrollHeight > PROMPT_COLLAPSED + 40) {
			root.find('.bgc-prompt').addClass('is-long');
			root.find('.bgc-prompt__more').prop('hidden', false);
		}
	}

	function renderComments(root, tid, comments) {
		const list = root.find('.bgc-comments__list').empty();
		root.find('.bgc-comments__count').text(comments.length);
		if (!comments.length) {
			list.append('<li class="bgc-comments__empty">עוד אין תגובות. מה דעתכם על היצירה?</li>');
			return;
		}
		comments.forEach((c) => {
			const li = $('<li class="bgc-comment"></li>').attr({ id: `comment-${c.pid}`, 'data-pid': c.pid });
			const profile = `${config.relative_path}/user/${c.user.userslug}`;
			const commentHref = `${config.relative_path}/gallery/${tid}#comment-${c.pid}`;
			$('<a class="bgc-comment__avatar"></a>').attr('href', profile).html(helpers.buildAvatar(c.user, '32px', true)).appendTo(li);
			const body = $('<div class="bgc-comment__body"></div>').appendTo(li);
			const head = $('<div class="bgc-comment__head"></div>').appendTo(body);
			// displayname comes escaped from the server, like everywhere in NodeBB
			$('<a class="bgc-comment__name"></a>').attr('href', profile).html(c.user.displayname).appendTo(head);
			$('<a class="bgc-comment__time timeago"></a>').attr({ title: c.timestampISO, href: commentHref }).appendTo(head);
			if (c.edited) {
				$('<span class="bgc-comment__edited">(נערך)</span>').appendTo(head);
			}
			const actions = $('<span class="bgc-comment__actions"></span>').appendTo(head);
			$('<button type="button" class="bgc-comment__action bgc-comment__copy" title="העתקת קישור לתגובה" aria-label="העתקת קישור לתגובה"><i class="fa-solid fa-link"></i></button>').appendTo(actions);
			if (c.canEdit) {
				$('<button type="button" class="bgc-comment__action bgc-comment__edit" title="עריכת תגובה"><i class="fa-solid fa-pen"></i> עריכה</button>').appendTo(actions);
			}
			// post content is sanitized HTML from the forum's own parser
			$('<div class="bgc-comment__content"></div>').html(c.content).appendTo(body);
			list.append(li);
		});
		list.find('.timeago').timeago();
	}

	function scrollToHashComment(root) {
		const m = /^#comment-(\d+)$/.exec(window.location.hash || '');
		if (!m) {
			return;
		}
		const target = root.find(`#comment-${m[1]}`);
		if (!target.length) {
			return;
		}
		target[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
		target.addClass('is-target');
		setTimeout(() => target.removeClass('is-target'), 2500);
	}

	async function openCommentEdit(root, tid, li, pid) {
		if (li.find('.bgc-comment__edit-form').length) {
			return;
		}
		const editBtn = li.find('.bgc-comment__edit').prop('disabled', true);
		let raw = '';
		try {
			({ content: raw } = await api.get(`/posts/${pid}/raw`));
		} catch (err) {
			editBtn.prop('disabled', false);
			return alerts.error(err);
		}
		const contentEl = li.find('.bgc-comment__content').prop('hidden', true);
		const form = $('<form class="bgc-comment__edit-form"></form>');
		const textarea = $('<textarea class="form-control" rows="3" maxlength="5000" aria-label="עריכת תגובה"></textarea>').val(raw || '').appendTo(form);
		const btns = $('<div class="bgc-comment__edit-actions"></div>').appendTo(form);
		const saveBtn = $('<button type="submit" class="btn btn-primary btn-sm">שמירה</button>').appendTo(btns);
		const cancelBtn = $('<button type="button" class="btn btn-outline-secondary btn-sm">ביטול</button>').appendTo(btns);

		const close = () => {
			form.remove();
			contentEl.prop('hidden', false);
			editBtn.prop('disabled', false);
		};
		cancelBtn.on('click', close);
		textarea.on('keydown', (e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				close();
			} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				form.trigger('submit');
			}
		});
		form.on('submit', async (e) => {
			e.preventDefault();
			const content = String(textarea.val() || '').trim();
			if (!content) {
				return textarea.trigger('focus');
			}
			saveBtn.prop('disabled', true);
			cancelBtn.prop('disabled', true);
			try {
				await api.put(`/posts/${pid}`, { content });
				alerts.success('התגובה עודכנה.', 2500);
				await reloadComments(root, tid);
			} catch (err) {
				alerts.error(err);
				saveBtn.prop('disabled', false);
				cancelBtn.prop('disabled', false);
			}
		});
		contentEl.after(form);
		textarea.trigger('focus');
	}

	async function reloadComments(root, tid) {
		try {
			const res = await fetch(`${config.relative_path}/api/gallery/${tid}`, { credentials: 'same-origin' });
			if (res.ok) {
				const fresh = await res.json();
				renderComments(root, tid, fresh.comments || []);
			}
		} catch (e) { /* keep what is shown */ }
	}

	async function sendReply(root, tid, form) {
		const textarea = form.find('textarea');
		const content = String(textarea.val() || '').trim();
		if (!content) {
			return textarea.trigger('focus');
		}
		const button = form.find('.bgc-reply__send').prop('disabled', true);
		try {
			const result = await api.post(`/topics/${tid}`, { content });
			textarea.val('');
			if (result && result.queued) {
				alerts.success('התגובה נשלחה, ותופיע אחרי אישור.', 5000);
			} else {
				await reloadComments(root, tid);
				const last = root.find('.bgc-comment').last()[0];
				if (last) {
					last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
				}
			}
		} catch (err) {
			alerts.error(err);
		} finally {
			button.prop('disabled', false);
		}
	}

	async function toggleLike(btn) {
		if (!app.user.uid) {
			return ajaxify.go('login');
		}
		const liked = btn.attr('data-upvoted') === 'true';
		const pid = btn.attr('data-pid');
		btn.prop('disabled', true);
		try {
			if (liked) {
				await api.del(`/posts/${pid}/vote`, {});
			} else {
				await api.put(`/posts/${pid}/vote`, { delta: 1 });
			}
			const votes = (parseInt(btn.attr('data-votes'), 10) || 0) + (liked ? -1 : 1);
			btn.attr({ 'data-upvoted': String(!liked), 'data-votes': votes, 'aria-pressed': String(!liked) })
				.toggleClass('is-liked', !liked);
			btn.find('i').toggleClass('fa-solid', !liked).toggleClass('fa-regular', liked);
			btn.find('.bgc-like__count').text(votes);
		} catch (err) {
			alerts.error(err);
		} finally {
			btn.prop('disabled', false);
		}
	}

	async function toggleReaction(root, tid, btn) {
		if (!app.user.uid) {
			return ajaxify.go('login');
		}
		const key = btn.attr('data-key');
		if (!key || btn.prop('disabled')) {
			return;
		}
		btn.prop('disabled', true);
		try {
			const res = await api.post(`/plugins/bina-gallery/items/${tid}/react`, { key });
			if (res && Array.isArray(res.reactions)) {
				res.reactions.forEach((r) => {
					const b = root.find(`.bgc-react[data-key="${r.key}"]`);
					if (!b.length) {
						return;
					}
					b.toggleClass('is-active', !!r.reacted).attr('aria-pressed', String(!!r.reacted));
					const cnt = b.find('.bgc-react__count').text(r.count).prop('hidden', !(r.count > 0));
					if (r.key === key && r.reacted) {
						b.removeClass('is-pop');
						void b[0].offsetWidth;
						b.addClass('is-pop');
					}
					void cnt;
				});
			}
		} catch (err) {
			alerts.error(err);
		} finally {
			btn.prop('disabled', false);
		}
	}

	async function toggleFollow(btn) {
		const following = btn.hasClass('is-following');
		const uid = btn.attr('data-uid');
		btn.prop('disabled', true);
		try {
			if (following) {
				await api.del(`/users/${uid}/follow`, {});
			} else {
				await api.put(`/users/${uid}/follow`, {});
			}
			btn.toggleClass('is-following', !following).attr('aria-pressed', String(!following));
		} catch (err) {
			alerts.error(err);
		} finally {
			btn.prop('disabled', false);
		}
	}

	async function copy(text, done) {
		try {
			await navigator.clipboard.writeText(text);
			alerts.success(done, 2000);
		} catch (err) {
			alerts.error('לא הצלחתי להעתיק. אפשר לסמן ולהעתיק ידנית.');
		}
	}

	return Item;
});
