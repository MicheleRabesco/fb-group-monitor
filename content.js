function extractPosts() {
  const articles = document.querySelectorAll('[role="feed"] [role="article"], [role="article"]');
  const posts = [];

  for (const article of articles) {
    // Skip comments/replies, which are nested [role="article"] elements inside a post
    if (article.parentElement?.closest('[role="article"]')) continue;

    const linkEl =
      article.querySelector('a[href*="/posts/"]') ||
      article.querySelector('a[href*="permalink"]') ||
      article.querySelector('a[href*="/groups/"][href*="/permalink/"]');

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
      // Fallback hash from first 120 chars if permalink isn't rendered yet
      id = `text_${text.slice(0, 120)}`;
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

// Wait briefly for Facebook's client-side feed to hydrate
setTimeout(scanAndReport, 2500);
