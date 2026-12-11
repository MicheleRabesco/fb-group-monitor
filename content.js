function isCommentArticle(article) {
  if (article.parentElement?.closest('[role="article"]')) return true;

  const ariaLabel = (article.getAttribute("aria-label") || "").trim().toLowerCase();
  if (/^(comment|commento|reply|risposta)/.test(ariaLabel)) return true;

  // If the only timestamp/permalink inside is a comment_id link, it's a comment
  const hasCommentLink = Boolean(article.querySelector('a[href*="comment_id="]'));
  const hasPostLink = Boolean(
    Array.from(article.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"], a[href*="permalink.php"]'))
      .find((a) => !a.href.includes("comment_id="))
  );
  if (hasCommentLink && !hasPostLink) return true;

  return false;
}

function extractPosts() {
  const feed = document.querySelector('[role="feed"]');
  const scope = feed || document;
  const articles = scope.querySelectorAll('[role="article"]');
  const posts = [];

  for (const article of articles) {
    if (isCommentArticle(article)) continue;

    const linkEl = Array.from(
      article.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"], a[href*="permalink.php"]')
    ).find((a) => !a.href.includes("comment_id="));

    const text = (article.innerText || "").trim();
    if (!text) continue;

    let id = null;
    if (linkEl?.href) {
      try {
        const url = new URL(linkEl.href);
        id = url.pathname;
      } catch {
        id = linkEl.href;
      }
    } else {
      // Facebook often renders permalinks lazily on hover; fall back to a normalized text key
      id = `text_${text.replace(/\s+/g, " ").slice(0, 140)}`;
    }

    posts.push({ id, text });
    if (posts.length >= 5) break;
  }

  return posts;
}

function scanAndReport() {
  const posts = extractPosts();
  if (posts.length > 0) {
    chrome.runtime.sendMessage({ type: "POSTS_DETECTED", posts });
  }
}

// Scan after initial hydration and once more in case the feed loads slowly
setTimeout(scanAndReport, 2500);
setTimeout(scanAndReport, 5500);
