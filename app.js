const LIMIT = 25;

const subredditInput = document.getElementById('subredditInput');
const fetchBtn       = document.getElementById('fetchBtn');
const loader         = document.getElementById('loader');
const errorDiv       = document.getElementById('error');
const postsDiv       = document.getElementById('posts');
const loadMoreWrap   = document.getElementById('loadMoreWrap');
const loadMoreBtn    = document.getElementById('loadMoreBtn');
const sortTabs       = document.querySelectorAll('.sort-tab');
const timeTabs       = document.querySelectorAll('.time-tab');
const timeTabsWrap   = document.getElementById('timeTabs');

let currentSort   = 'top';
let currentTime   = 'day';
let afterToken    = null;
let isFetching    = false;

// ── Helpers ──────────────────────────────────────────────────────
function setLoading(on) {
  loader.hidden     = !on;
  fetchBtn.disabled = on;
  loadMoreBtn.disabled = on;
  isFetching = on;
}
function showError(msg) { errorDiv.textContent = msg; errorDiv.hidden = false; }
function clearError()   { errorDiv.hidden = true; }

function formatScore(n) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function formatComments(n) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function timeAgo(utc) {
  const diff = Math.floor(Date.now() / 1000 - utc);
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function getDomain(url) {
  try { return new URL(url).hostname.replace('www.', ''); }
  catch { return ''; }
}

function getThumb(post) {
  const t = post.thumbnail;
  if (t && t.startsWith('http')) return { type: 'img', src: t };

  // map post hint to emoji
  const hint = post.post_hint || '';
  if (hint === 'image' || hint === 'rich:video' || hint === 'hosted:video') return { type: 'emoji', icon: '🖼️' };
  if (post.is_self) return { type: 'emoji', icon: '📝' };
  if (t === 'nsfw') return { type: 'emoji', icon: '🔞' };
  if (t === 'spoiler') return { type: 'emoji', icon: '🙈' };
  return { type: 'emoji', icon: '🔗' };
}

function getAwards(post) {
  const total = post.total_awards_received || 0;
  if (!total) return '';
  return `🏅 ${total}`;
}

// ── Render posts ─────────────────────────────────────────────────
function renderPosts(posts, append = false) {
  if (!append) postsDiv.innerHTML = '';

  posts.forEach(({ data: p }) => {
    const link = p.is_self
      ? `https://www.reddit.com${p.permalink}`
      : p.url;

    const card = document.createElement('a');
    card.className = 'post-card';
    card.href = link;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    const thumb = getThumb(p);
    const thumbHtml = thumb.type === 'img'
      ? `<img class="post-thumb" src="${thumb.src}" alt="" loading="lazy" onerror="this.parentNode.innerHTML='<div class=\\'post-thumb-placeholder\\'>🔗</div>'">`
      : `<div class="post-thumb-placeholder">${thumb.icon}</div>`;

    const flairHtml = p.link_flair_text
      ? `<span class="post-flair">${p.link_flair_text}</span>`
      : '';

    const awards = getAwards(p);

    card.innerHTML = `
      <div class="post-score">
        <span class="score-num">${formatScore(p.score)}</span>
        <span class="score-label">pts</span>
      </div>
      ${thumbHtml}
      <div class="post-content">
        <div class="post-meta-top">
          <span class="post-sub">r/${p.subreddit}</span>
          ${flairHtml}
        </div>
        <div class="post-title">${p.title}</div>
        <div class="post-meta-bottom">
          <span class="post-author">u/${p.author}</span>
          <span class="post-comments">💬 ${formatComments(p.num_comments)}</span>
          ${awards ? `<span class="post-awards">${awards}</span>` : ''}
          <span class="post-domain">${getDomain(p.url)}</span>
        </div>
      </div>
    `;

    postsDiv.appendChild(card);
  });
}

// ── Fetch ────────────────────────────────────────────────────────
async function fetchPosts(append = false) {
  if (isFetching) return;
  clearError();

  const sub = subredditInput.value.trim().replace(/^r\//, '') || 'all';
  subredditInput.value = sub;

  const timeParam = currentSort === 'top' ? `&t=${currentTime}` : '';
  const afterParam = append && afterToken ? `&after=${afterToken}` : '';
  const url = `https://www.reddit.com/r/${sub}/${currentSort}.json?limit=${LIMIT}${timeParam}${afterParam}`;

  if (!append) {
    postsDiv.innerHTML = '';
    afterToken = null;
    loadMoreWrap.hidden = true;
  }

  setLoading(true);
  try {
    const res = await fetch(url, {
      headers: { 'Accept': 'application/json' }
    });

    if (res.status === 404) throw new Error(`r/${sub} not found.`);
    if (res.status === 403) throw new Error(`r/${sub} is private.`);
    if (!res.ok) throw new Error(`Reddit returned ${res.status}. Try again.`);

    const data = await res.json();
    const posts = data?.data?.children?.filter(p => !p.data.stickied) || [];

    if (!posts.length) {
      if (!append) showError('No posts found.');
      loadMoreWrap.hidden = true;
      return;
    }

    afterToken = data.data.after;
    renderPosts(posts, append);
    loadMoreWrap.hidden = !afterToken;
  } catch (err) {
    showError(err.message || 'Failed to load posts.');
  } finally {
    setLoading(false);
  }
}

// ── Sort tabs ────────────────────────────────────────────────────
sortTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    sortTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentSort = tab.dataset.sort;
    // time filter only makes sense for "top"
    timeTabsWrap.classList.toggle('hidden-tabs', currentSort !== 'top');
    fetchPosts();
  });
});

// ── Time tabs ─────────────────────────────────────────────────────
timeTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    timeTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentTime = tab.dataset.time;
    if (currentSort === 'top') fetchPosts();
  });
});

// ── Controls ─────────────────────────────────────────────────────
fetchBtn.addEventListener('click', () => fetchPosts());
subredditInput.addEventListener('keydown', e => { if (e.key === 'Enter') fetchPosts(); });
loadMoreBtn.addEventListener('click', () => fetchPosts(true));

// ── Init ─────────────────────────────────────────────────────────
fetchPosts();
