'use strict';

define('forum/gallery', ['api', 'alerts', 'helpers'], function (api, alerts, helpers) {
	const Gallery = {};

	const USAGE_SHOWN = {
		none: { icon: 'fa-lock', text: 'שימוש רק באישור היוצר' },
		personal: { icon: 'fa-user-check', text: 'מותר לשימוש אישי' },
		commercial: { icon: 'fa-circle-check', text: 'מותר לשימוש אישי ומסחרי' },
	};

	let lightbox = null;
	let current = -1;
	let loadSeq = 0;
	const preloaded = new Set();
	const details = new Map(); // tid -> { tool, styles, prompt, reactions } loaded for the lightbox

	Gallery.init = function () {
		const root = $('.bina-gallery');

		// The share window lives in public/upload.js, shared with the creation page's edit button
		root.on('click', '.bg-share', async function () {
			const btn = $(this);
			const [upload] = await app.require(['bina-gallery-upload']);
			upload.open({
				cid: parseInt(btn.attr('data-cid'), 10),
				willQueue: btn.attr('data-will-queue') === 'true',
				lastUsage: btn.attr('data-last-usage') || '',
				activeChallenge: btn.attr('data-challenge') || '',
				forChallenge: btn.attr('data-for-challenge') === 'true',
			});
		});

		// /gallery?share=1 (the "new topic" button of the gallery category) opens the share window
		const params = new URLSearchParams(window.location.search);
		if (params.get('share') === '1') {
			params.delete('share');
			const query = params.toString();
			window.history.replaceState(window.history.state, '', window.location.pathname + (query ? `?${query}` : ''));
			root.find('.bg-share').first().trigger('click');
		}

		// The heart on a card (shown on hover) likes without opening the creation (topic 360)
		root.on('click', '.bg-card__like', function (e) {
			e.preventDefault();
			e.stopPropagation();
			toggleLike($(this).closest('.bg-card'));
		});
		root.on('keydown', '.bg-card__like', function (e) {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				e.stopPropagation();
				toggleLike($(this).closest('.bg-card'));
			}
		});

		root.on('click', '.bg-open', function (e) {
			if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) {
				return;
			}
			// ajaxify handles every link click on the page, so stop the event here
			e.preventDefault();
			e.stopPropagation();
			const cards = orderedCards(root);
			openLightbox(cards, cards.index(this));
		});

		root.on('click', '.bg-load-more', loadMore);

		// Filters: every change reloads the gallery with the chosen tool / style / usage
		root.on('change', '.bg-filters select', function () {
			const params = new URLSearchParams();
			$(this).closest('form').serializeArray().forEach(({ name, value }) => {
				if (value && !(name === 'sort' && value === 'new')) {
					params.set(name, value);
				}
			});
			const qs = params.toString();
			ajaxify.go(`gallery${qs ? `?${qs}` : ''}`);
		});
		root.on('submit', '.bg-filters', e => e.preventDefault());

		masonry.init(root.find('.bg-grid'));
		initSorts(root.find('.bg-sorts'));

		// Back from a creation page: the pages that were loaded and the scroll position come back (topic 315);
		// a fresh visit to the gallery starts at page 1.
		restoreState(root);

		$(window).one('action:ajaxify.start', () => {
			saveState(root);
			dropLightboxHistory();
			closeLightbox(true);
			masonry.destroy();
		});
	};

	// core's popstate handler loads the page again and replaces history.state, so the state is kept in
	// sessionStorage; it is used only when the page was reached with the back/forward button
	let lastPopState = 0;
	window.addEventListener('popstate', () => {
		lastPopState = Date.now();
	}, true);
	const STATE_KEY = 'binaGalleryState';

	function saveState(root) {
		try {
			const btn = root.find('.bg-load-more');
			// pages loaded so far; 9999 when the "load more" button is gone (everything is loaded)
			const pages = btn.length ? parseInt(btn.attr('data-next'), 10) - 1 : 9999;
			window.sessionStorage.setItem(STATE_KEY, JSON.stringify({
				url: window.location.pathname + window.location.search,
				pages,
				scroll: Math.round(window.scrollY),
			}));
		} catch (e) { /* storage may be unavailable */ }
	}

	async function restoreState(root) {
		let st = null;
		try {
			st = JSON.parse(window.sessionStorage.getItem(STATE_KEY));
			window.sessionStorage.removeItem(STATE_KEY);
		} catch (e) { /* none */ }
		if (!st || st.url !== window.location.pathname + window.location.search ||
			Date.now() - lastPopState > 6000 || !(st.pages > 1) || !(st.scroll >= 0)) {
			return;
		}
		for (let i = 0; i < 40; i += 1) {
			const btn = root.find('.bg-load-more');
			if (!btn.length || parseInt(btn.attr('data-next'), 10) - 1 >= st.pages) {
				break;
			}
			await loadMore.call(btn[0]); // eslint-disable-line no-await-in-loop
		}
		// core scrolls to the top when the page change ends; the position is set after that (twice, the
		// grid is laid out by script)
		const scroll = () => window.scrollTo(0, st.scroll);
		if ($('#content').hasClass('ajaxifying')) {
			$(window).one('action:ajaxify.end', () => setTimeout(scroll, 80));
		} else {
			requestAnimationFrame(scroll);
		}
		setTimeout(scroll, 600);
	}

	// Cards in their real order (the order of the list), not the order of the columns:
	// "creation of the day" first, then the grid by data-index. Used by the lightbox and its keys.
	function orderedCards(root) {
		const grid = root.find('.bg-grid .bg-card').toArray()
			.sort((a, b) => (parseInt(a.dataset.index, 10) || 0) - (parseInt(b.dataset.index, 10) || 0));
		return $(root.find('.bg-featured').toArray().concat(grid));
	}

	// On narrow screens the sort tabs scroll sideways. Bring the active tab into view (it can be the
	// last one, e.g. "יוצרים מובילים") and fade the edges so it is clear there is more to scroll.
	function initSorts(list) {
		const el = list[0];
		if (!el) {
			return;
		}
		const update = () => {
			const max = el.scrollWidth - el.clientWidth;
			const pos = Math.abs(el.scrollLeft); // negative in RTL
			el.classList.toggle('is-scrollable', max > 2);
			el.classList.toggle('at-start', pos < 2);
			el.classList.toggle('at-end', pos > max - 2);
		};
		const active = el.querySelector('.nav-link.active');
		if (active && el.scrollWidth > el.clientWidth) {
			const box = el.getBoundingClientRect();
			const tab = active.getBoundingClientRect();
			el.scrollLeft += (tab.left + (tab.width / 2)) - (box.left + (box.width / 2));
		}
		update();
		el.addEventListener('scroll', update, { passive: true });
		$(window).on('resize.binaSorts', update);
		$(window).one('action:ajaxify.start', () => $(window).off('resize.binaSorts'));
	}

	/* -------------------------------------------------------- masonry */

	// Each card goes, in order, into the column that is currently the shortest (ties: the first
	// column, which is the rightmost in RTL). So the newest creations always fill the top row.
	// Card heights are known before the images load, from the width/height attributes the server adds.
	// The layout is rebuilt only when the number of columns changes; "load more" only adds cards.
	const masonry = {
		grid: null,
		cols: [],
		count: 0,
		onResize: null,

		init(grid) {
			this.destroy();
			if (!grid.length) {
				return;
			}
			this.grid = grid;
			this.layout();
			let frame = 0;
			this.onResize = () => {
				cancelAnimationFrame(frame);
				frame = requestAnimationFrame(() => {
					if (this.grid && this.columnCount() !== this.count) {
						this.layout();
					}
				});
			};
			window.addEventListener('resize', this.onResize);
		},

		destroy() {
			if (this.onResize) {
				window.removeEventListener('resize', this.onResize);
			}
			this.grid = null;
			this.cols = [];
			this.count = 0;
			this.onResize = null;
		},

		columnCount() {
			const n = parseInt(getComputedStyle(this.grid[0]).getPropertyValue('--bg-cols'), 10);
			return n > 0 ? n : 1;
		},

		layout() {
			const grid = this.grid;
			const cards = grid.find('.bg-card').toArray()
				.sort((a, b) => (parseInt(a.dataset.index, 10) || 0) - (parseInt(b.dataset.index, 10) || 0));
			this.count = this.columnCount();
			grid.find('.bg-col').remove();
			this.cols = [];
			for (let i = 0; i < this.count; i += 1) {
				this.cols.push($('<div class="bg-col"></div>').appendTo(grid)[0]);
			}
			grid.addClass('bg-grid--masonry');
			this.add(cards);
		},

		add(cards) {
			if (!this.grid) {
				return;
			}
			cards.forEach((card) => {
				let target = this.cols[0];
				let min = Infinity;
				this.cols.forEach((col) => {
					const height = col.getBoundingClientRect().height;
					if (height < min - 0.5) {
						min = height;
						target = col;
					}
				});
				target.appendChild(card);
			});
		},
	};

	/* ------------------------------------------------------ load more */

	async function loadMore() {
		const btn = $(this);
		const next = parseInt(btn.attr('data-next'), 10);
		const root = btn.closest('.bina-gallery');
		// the gallery itself, or another list of creations (the profile tab) that names its own API
		const url = root.attr('data-api') ?
			`${config.relative_path}${root.attr('data-api')}?page=${next}` :
			`${config.relative_path}/api/gallery?sort=${encodeURIComponent(root.attr('data-sort') || 'new')}&page=${next}` +
				(root.attr('data-query') ? `&${root.attr('data-query')}` : '');
		btn.prop('disabled', true);
		try {
			const res = await fetch(url, {
				credentials: 'same-origin',
			});
			const data = await res.json();
			const cards = data.items.map(item => buildCard(item)[0]);
			if (masonry.grid) {
				masonry.add(cards);
			} else {
				root.find('.bg-grid').append(cards);
			}
			if (data.hasMore) {
				btn.attr('data-next', data.nextPage).prop('disabled', false);
			} else {
				btn.closest('.bg-more').remove();
			}
		} catch (err) {
			btn.prop('disabled', false);
			alerts.error('[[error:no-connection]]');
		}
	}

	function decode(html) {
		const t = document.createElement('textarea');
		t.innerHTML = html;
		return t.value;
	}

	function buildCard(item) {
		const a = $('<a class="bg-card bg-open"></a>');
		a.attr({
			href: `${config.relative_path}/gallery/${item.tid}`,
			'data-index': item.index,
			'data-tid': item.tid,
			'data-pid': item.pid,
			'data-image': item.image,
			'data-large': item.large || '',
			'data-title': decode(item.title),
			'data-votes': item.votes,
			'data-upvoted': item.upvoted,
			'data-replies': item.replies,
			'data-author': decode(item.user.displayname),
			'data-userslug': item.user.userslug,
			'data-tool': decode(item.tool || ''),
			'data-styles': decode(item.styles || ''),
			'data-has-prompt': String(!!item.hasPrompt),
			'data-usage': item.usage || '',
		});
		const img = $('<img loading="lazy" decoding="async">').attr({ src: item.thumb || item.image, alt: decode(item.title) });
		if (item.w > 0 && item.h > 0) {
			img.attr({ width: item.w, height: item.h });
		}
		img.appendTo(a);
		$('<span class="bg-card__like" role="button" tabindex="0" aria-label="אהבתי"><i class="fa-heart"></i></span>').appendTo(a);
		renderCardLike(a);
		if (item.usage && USAGE_SHOWN[item.usage]) {
			const u = USAGE_SHOWN[item.usage];
			$('<span class="bg-card__usage"></span>')
				.attr({ 'data-usage': item.usage, title: u.text, 'aria-label': u.text })
				.append($('<i></i>').addClass(`fa-solid ${u.icon}`))
				.appendTo(a);
		}
		if (item.challengeMedal) {
			$('<span class="bg-card__medal" title="מקום מוביל באתגר השבוע"></span>').text(item.challengeMedal).appendTo(a);
		}
		const overlay = $('<div class="bg-card__overlay"></div>').appendTo(a);
		$('<div class="bg-card__title"></div>').html(item.title).appendTo(overlay);
		const meta = $('<div class="bg-card__meta"></div>').appendTo(overlay);
		$('<span class="bg-card__author"></span>')
			.html(`${helpers.buildAvatar(item.user, '20px', true)} `)
			.append(document.createTextNode(decode(item.user.displayname)))
			.appendTo(meta);
		$('<span class="bg-card__stats"></span>').html(
			`<span class="bg-card__votes"><i class="fa-solid fa-heart"></i> <span class="bg-count">${parseInt(item.votes, 10) || 0}</span></span> ` +
			`<span><i class="fa-regular fa-comment"></i> ${parseInt(item.replies, 10) || 0}</span>`
		).appendTo(meta);
		return a;
	}

	function renderCardLike(card) {
		const liked = card[0].dataset.upvoted === 'true';
		card.find('.bg-card__like').toggleClass('is-liked', liked).attr('aria-pressed', String(liked))
			.find('i').toggleClass('fa-solid', liked).toggleClass('fa-regular', !liked);
	}

	/* ------------------------------------------------------- lightbox */

	// The back button closes the picture instead of leaving the gallery (topic 315). An entry with the
	// same address is pushed when the picture opens; core's popstate handler would navigate to that
	// address again (reloading the gallery), so while the picture is open, or when we close it
	// ourselves with history.back(), our handler (capture, registered first) stops the event.
	let historyPushed = false;
	let swallowPop = false;

	function onPopState(e) {
		if (lightbox || swallowPop) {
			e.stopImmediatePropagation();
			swallowPop = false;
			historyPushed = false;
			window.removeEventListener('popstate', onPopState, true);
			if (lightbox) {
				closeLightbox(true);
			}
		}
	}

	function pushLightboxHistory() {
		if (historyPushed) {
			return;
		}
		const url = location.pathname.slice(config.relative_path.length + 1) + location.search;
		window.history.pushState({ url, binaLightbox: true }, '');
		historyPushed = true;
		window.addEventListener('popstate', onPopState, true);
	}

	// leaving the page (a link inside the picture, the menu): no history.back(), the new page has its own entry
	function dropLightboxHistory() {
		historyPushed = false;
		swallowPop = false;
		window.removeEventListener('popstate', onPopState, true);
	}

	function openLightbox(cards, index) {
		closeLightbox(true);
		pushLightboxHistory();
		lightbox = $(`
			<div class="bg-lightbox" role="dialog" aria-modal="true" tabindex="-1">
				<div class="bg-lb__backdrop" aria-hidden="true"></div>
				<div class="bg-lb__topbar">
					<span class="bg-lb__counter" aria-live="polite"></span>
					<button type="button" class="bg-lb__close" aria-label="סגירה"><i class="fa-solid fa-xmark"></i></button>
				</div>
				<div class="bg-lb__stage">
					<button type="button" class="bg-lb__nav bg-lb__prev" aria-label="הקודמת"><i class="fa-solid fa-chevron-right"></i></button>
					<div class="bg-lb__media">
						<img class="bg-lb__img" alt="" draggable="false">
						<div class="bg-lb__spinner" hidden aria-hidden="true"><i class="fa-solid fa-spinner fa-spin"></i></div>
					</div>
					<button type="button" class="bg-lb__nav bg-lb__next" aria-label="הבאה"><i class="fa-solid fa-chevron-left"></i></button>
					<i class="fa-solid fa-heart bg-lb__burst" aria-hidden="true"></i>
				</div>
				<figcaption class="bg-lb__caption">
					<div class="bg-lb__caption-inner">
						<div class="bg-lb__title"></div>
						<div class="bg-lb__row">
							<div class="bg-lb__who">
								<a class="bg-lb__author"></a>
								<span class="bg-lb__tool" hidden><i class="fa-solid fa-wand-magic-sparkles"></i> <span></span></span>
								<span class="bg-lb__styles"></span>
							</div>
							<div class="bg-lb__actions">
								<button type="button" class="btn btn-sm btn-outline-light bg-lb__prompt-toggle" aria-expanded="false" hidden><i class="fa-solid fa-terminal"></i> פרומפט</button>
								<button type="button" class="btn btn-sm bg-lb__like"><i class="fa-heart"></i> <span class="bg-lb__count"></span></button>
								<a class="btn btn-sm btn-light bg-lb__topic"><i class="fa-regular fa-comment"></i> <span class="bg-lb__replies"></span> · לעמוד היצירה</a>
							</div>
						</div>
						<div class="bg-lb__usage" hidden><i class="fa-solid"></i> <span></span></div>
						<div class="bg-lb__reactions" role="group" aria-label="תגובות אימוג׳י"></div>
						<div class="bg-lb__prompt" hidden>
							<button type="button" class="btn btn-sm btn-outline-light bg-lb__copy"><i class="fa-regular fa-copy"></i> העתקה</button>
							<pre class="bg-lb__prompt-text" dir="auto"></pre>
						</div>
					</div>
				</figcaption>
			</div>
		`).appendTo('body');
		$('body').addClass('bg-lightbox-open');
		requestAnimationFrame(() => lightbox && lightbox.addClass('is-open'));

		lightbox.on('click', function (e) {
			if (e.target === this || $(e.target).is('.bg-lb__stage, .bg-lb__media')) {
				closeLightbox();
			}
		});
		lightbox.on('click', '.bg-lb__close', closeLightbox);
		lightbox.on('click', '.bg-lb__prev', (e) => {
			e.stopPropagation();
			show(cards, current - 1, -1);
		});
		lightbox.on('click', '.bg-lb__next', (e) => {
			e.stopPropagation();
			show(cards, current + 1, 1);
		});
		lightbox.on('click', '.bg-lb__like', () => toggleLike(cards.eq(current)));
		lightbox.on('click', '.bg-lb__react', function () { toggleLightboxReaction(cards.eq(current), $(this)); });
		lightbox.on('click', '.bg-lb__topic, .bg-lb__author', closeLightbox);
		lightbox.on('click', '.bg-lb__prompt-toggle', function () {
			const open = $(this).attr('aria-expanded') !== 'true';
			$(this).attr('aria-expanded', String(open)).toggleClass('active', open);
			lightbox.find('.bg-lb__prompt').prop('hidden', !open);
			lightbox.toggleClass('bg-lb--prompt', open);
		});
		lightbox.on('click', '.bg-lb__copy', () => copyText(lightbox.find('.bg-lb__prompt-text').text()));
		$(document).on('keydown.binaGallery', (e) => {
			if (e.key === 'Escape') {
				closeLightbox();
			} else if (e.key === 'ArrowLeft') {
				show(cards, current + 1, 1); // RTL: left is "next"
			} else if (e.key === 'ArrowRight') {
				show(cards, current - 1, -1);
			}
		});

		// Double-click (mouse) or double-tap (touch) on the picture likes it (topic 360). It only adds a
		// like, never removes one, so a double tap cannot undo a like by accident.
		let lastTap = 0;
		let touchMoved = false;
		const likeByGesture = () => {
			const card = cards.eq(current);
			const burst = lightbox.find('.bg-lb__burst').removeClass('is-on');
			void burst[0].offsetWidth; // restart the animation
			burst.addClass('is-on');
			if (card[0].dataset.upvoted !== 'true') {
				toggleLike(card);
			}
		};
		lightbox.on('dblclick', '.bg-lb__img', (e) => {
			e.preventDefault();
			likeByGesture();
		});
		lightbox.on('touchend', '.bg-lb__img', (e) => {
			if (touchMoved || e.originalEvent.changedTouches.length !== 1 || e.originalEvent.touches.length) {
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

		// Live interactive touch swipe: follows the finger smoothly in real time.
		// RTL: next creation is to the left, so dragging right (dx > 0) pulls in the next image.
		const media = lightbox.find('.bg-lb__media');
		const backdrop = lightbox.find('.bg-lb__backdrop');
		let touch = null;
		lightbox.on('touchstart', (e) => {
			const t = e.originalEvent.touches;
			touchMoved = false;
			touch = t.length === 1 && !$(e.target).closest('.bg-lb__prompt, .bg-lb__actions, .bg-lb__reactions, .bg-lb__nav, .bg-lb__close').length ?
				{ x: t[0].clientX, y: t[0].clientY, time: Date.now(), axis: '' } : null;
			if (touch) {
				media.addClass('is-dragging');
			}
		});
		lightbox.on('touchmove', (e) => {
			if (!touch || e.originalEvent.touches.length !== 1) {
				return;
			}
			const t = e.originalEvent.touches[0];
			const dx = t.clientX - touch.x;
			const dy = t.clientY - touch.y;
			if (!touch.axis && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
				touch.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
				touchMoved = true;
			}
			if (touch.axis === 'x') {
				e.preventDefault();
				const atEdge = (dx > 0 && current >= cards.length - 1) || (dx < 0 && current <= 0);
				const offset = atEdge ? dx * 0.25 : dx;
				media.css('transform', `translate3d(${offset}px, 0, 0)`);
			} else if (touch.axis === 'y' && dy > 0) {
				e.preventDefault();
				const scale = 1 - Math.min(dy / 900, 0.16);
				media.css('transform', `translate3d(0, ${dy}px, 0) scale(${scale})`);
				backdrop.css('opacity', Math.max(0.25, 1 - (dy / 450)));
			}
		});
		lightbox.on('touchend touchcancel', (e) => {
			if (!touch) {
				return;
			}
			const t = e.originalEvent.changedTouches[0];
			const dx = t ? t.clientX - touch.x : 0;
			const dy = t ? t.clientY - touch.y : 0;
			const elapsed = Math.max(1, Date.now() - touch.time);
			const axis = touch.axis;
			touch = null;
			media.removeClass('is-dragging');
			backdrop.css('opacity', '');

			if (axis === 'x') {
				const fast = Math.abs(dx) / elapsed > 0.45 && Math.abs(dx) > 25;
				const dir = dx > 0 ? 1 : -1;
				const nextIdx = current + dir;
				if ((Math.abs(dx) > 55 || fast) && nextIdx >= 0 && nextIdx < cards.length) {
					media.css('transform', '');
					show(cards, nextIdx, dir);
					return;
				}
			} else if (axis === 'y' && dy > 95) {
				closeLightbox();
				return;
			}
			media.css('transform', '');
		});

		show(cards, index, 0);
		lightbox.trigger('focus');
	}

	function preloadCard(card) {
		if (!card || !card.length) {
			return;
		}
		const d = card[0].dataset;
		const src = d.large || d.image;
		if (src && !preloaded.has(src)) {
			preloaded.add(src);
			const img = new Image();
			img.src = src;
		}
	}

	function show(cards, index, dir) {
		if (!lightbox || index < 0 || index >= cards.length) {
			return;
		}
		const prevIndex = current;
		current = index;
		const card = cards.eq(index);
		const d = card[0].dataset;
		const thumbSrc = card.find('img').attr('src') || d.image;
		const hdSrc = d.large || d.image;
		const imgEl = lightbox.find('.bg-lb__img');
		const media = lightbox.find('.bg-lb__media');
		const spinner = lightbox.find('.bg-lb__spinner').prop('hidden', true);

		// Smooth directional slide-in when switching between images
		const direction = dir || (prevIndex >= 0 ? (index > prevIndex ? 1 : -1) : 0);
		media.removeClass('is-enter-next is-enter-prev');
		if (direction !== 0) {
			void media[0].offsetWidth;
			media.addClass(direction > 0 ? 'is-enter-next' : 'is-enter-prev');
		}

		// Show cached grid thumbnail immediately (0ms), then cross-swap to HD once decoded
		const seq = ++loadSeq;
		imgEl.attr({ src: preloaded.has(hdSrc) ? hdSrc : thumbSrc, alt: d.title });
		if (hdSrc && hdSrc !== thumbSrc && !preloaded.has(hdSrc)) {
			const spinTimer = setTimeout(() => {
				if (lightbox && loadSeq === seq) {
					spinner.prop('hidden', false);
				}
			}, 200);
			const loader = new Image();
			loader.onload = () => {
				clearTimeout(spinTimer);
				preloaded.add(hdSrc);
				if (lightbox && loadSeq === seq) {
					imgEl.attr('src', hdSrc);
					spinner.prop('hidden', true);
				}
			};
			loader.onerror = () => {
				clearTimeout(spinTimer);
				if (lightbox && loadSeq === seq) {
					spinner.prop('hidden', true);
				}
			};
			loader.src = hdSrc;
		}

		// Preload adjacent creations in the background for instant swiping
		preloadCard(cards.eq(index + 1));
		preloadCard(cards.eq(index - 1));

		// blurred copy of the picture behind it, instead of a flat dark background (topic 360)
		lightbox.find('.bg-lb__backdrop').css('background-image', `url(${JSON.stringify(thumbSrc)})`);
		lightbox.find('.bg-lb__counter').text(`${index + 1} / ${cards.length}`);
		lightbox.find('.bg-lb__title').text(d.title);
		lightbox.find('.bg-lb__author').text(d.author).attr('href', `${config.relative_path}/user/${d.userslug}`);
		lightbox.find('.bg-lb__topic').attr('href', card.attr('href'));
		lightbox.find('.bg-lb__replies').text(d.replies);
		lightbox.find('.bg-lb__prev').toggleClass('invisible', index === 0);
		lightbox.find('.bg-lb__next').toggleClass('invisible', index === cards.length - 1);
		renderLike(card);
		renderDetails(card);
	}

	// Tool and styles come with the card; the prompt (which can be long) is loaded when needed.
	function renderDetails(card) {
		const d = card[0].dataset;
		const usage = USAGE_SHOWN[d.usage];
		const usageEl = lightbox.find('.bg-lb__usage').prop('hidden', !usage).attr('data-usage', d.usage || '');
		if (usage) {
			usageEl.find('i').attr('class', `fa-solid ${usage.icon}`);
			usageEl.find('span').text(usage.text);
		}
		lightbox.find('.bg-lb__tool').prop('hidden', !d.tool).find('span').text(d.tool || '');
		const styles = lightbox.find('.bg-lb__styles').empty();
		(d.styles ? d.styles.split(',') : []).map(st => st.trim()).filter(Boolean)
			.forEach(st => $('<span class="bg-lb__style"></span>').text(st).appendTo(styles));

		const toggle = lightbox.find('.bg-lb__prompt-toggle');
		const panel = lightbox.find('.bg-lb__prompt');
		const text = lightbox.find('.bg-lb__prompt-text').text('');
		const reactionsBox = lightbox.find('.bg-lb__reactions').empty();
		const hasPrompt = d.hasPrompt === 'true';
		toggle.prop('hidden', !hasPrompt);
		if (!hasPrompt) {
			panel.prop('hidden', true);
			lightbox.removeClass('bg-lb--prompt');
			toggle.attr('aria-expanded', 'false').removeClass('active');
		}
		const tid = d.tid;
		loadDetails(tid).then((data) => {
			if (lightbox && current >= 0 && cardsTidMatch(tid) && data) {
				if (hasPrompt) {
					text.text(data.prompt || '');
				}
				renderLightboxReactions(reactionsBox, data.reactions || []);
			}
		});
	}

	function cardsTidMatch(tid) {
		return lightbox && lightbox.find('.bg-lb__topic').attr('href') === `${config.relative_path}/gallery/${tid}`;
	}

	function renderLightboxReactions(box, list) {
		box.empty();
		list.forEach((r) => {
			const btn = $('<button type="button" class="bg-lb__react"></button>')
				.toggleClass('is-active', !!r.reacted)
				.attr({ 'data-key': r.key, title: r.label, 'aria-label': r.label, 'aria-pressed': String(!!r.reacted) });
			$('<span class="bg-lb__react-emoji" aria-hidden="true"></span>').text(r.emoji).appendTo(btn);
			$('<span class="bg-lb__react-count"></span>').text(r.count).prop('hidden', !(r.count > 0)).appendTo(btn);
			box.append(btn);
		});
	}

	async function toggleLightboxReaction(card, btn) {
		if (!app.user.uid) {
			closeLightbox();
			return ajaxify.go('login');
		}
		const tid = card && card[0] && card[0].dataset.tid;
		const key = btn.attr('data-key');
		if (!tid || !key || btn.prop('disabled')) {
			return;
		}
		btn.prop('disabled', true);
		try {
			const res = await api.post(`/plugins/bina-gallery/items/${tid}/react`, { key });
			if (res && Array.isArray(res.reactions)) {
				if (details.has(tid)) {
					const cached = await details.get(tid);
					if (cached) {
						cached.reactions = res.reactions;
					}
				}
				if (lightbox && cardsTidMatch(tid)) {
					renderLightboxReactions(lightbox.find('.bg-lb__reactions'), res.reactions);
				}
			}
		} catch (err) {
			alerts.error(err);
		} finally {
			btn.prop('disabled', false);
		}
	}

	async function loadDetails(tid) {
		if (!details.has(tid)) {
			details.set(tid, api.get(`/plugins/bina-gallery/items/${tid}`, {}).catch(() => {
				details.delete(tid);
				return null;
			}));
		}
		return details.get(tid);
	}

	async function copyText(value) {
		try {
			await navigator.clipboard.writeText(value);
			alerts.success('הפרומפט הועתק.', 2000);
		} catch (err) {
			// older browsers / no permission: select the text so it can be copied by hand
			const range = document.createRange();
			range.selectNodeContents(lightbox.find('.bg-lb__prompt-text')[0]);
			const sel = window.getSelection();
			sel.removeAllRanges();
			sel.addRange(range);
		}
	}

	function renderLike(card) {
		const d = card[0].dataset;
		const liked = d.upvoted === 'true';
		lightbox.find('.bg-lb__like')
			.toggleClass('btn-danger', liked).toggleClass('btn-outline-light', !liked)
			.attr('aria-pressed', liked)
			.find('i').toggleClass('fa-solid', liked).toggleClass('fa-regular', !liked);
		lightbox.find('.bg-lb__count').text(d.votes);
	}

	async function toggleLike(card) {
		if (!app.user.uid) {
			closeLightbox();
			return ajaxify.go('login');
		}
		const d = card[0].dataset;
		if (d.voting === 'true') {
			return; // a quick second tap would send the same vote twice
		}
		d.voting = 'true';
		const liked = d.upvoted === 'true';
		try {
			if (liked) {
				await api.del(`/posts/${d.pid}/vote`, {});
			} else {
				await api.put(`/posts/${d.pid}/vote`, { delta: 1 });
			}
			const votes = (parseInt(d.votes, 10) || 0) + (liked ? -1 : 1);
			card.attr({ 'data-upvoted': String(!liked), 'data-votes': votes });
			card.find('.bg-count').text(votes);
			renderCardLike(card);
			if (lightbox) {
				renderLike(card);
			}
		} catch (err) {
			alerts.error(err);
		} finally {
			delete d.voting;
		}
	}

	function closeLightbox(fromPopState) {
		const wasOpen = !!lightbox;
		if (lightbox) {
			lightbox.remove();
			lightbox = null;
		}
		if (wasOpen && !fromPopState && historyPushed) {
			swallowPop = true;
			window.history.back();
		}
		current = -1;
		$('body').removeClass('bg-lightbox-open');
		$(document).off('keydown.binaGallery');
	}

	return Gallery;
});
