function extractPosts() {
  const articles = document.querySelectorAll('[role="feed"] [role="article"], [role="article"]');
  const posts = [];

  for (const article of articles) {
    // Skip nested [role="article"] elements (comments/replies)
    if (article.parentElement?.closest('[role="article"]')) continue;

    // Skip elements explicitly labeled as comments or replies
    const ariaLabel = (article.getAttribute("aria-label") || "").toLowerCase();
    if (/^(comment|commento|reply|risposta)/.test(ariaLabel)) continue;

    // Require a real post permalink (and ignore comment links with comment_id=)
    const linkEl = Array.from(
      article.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"], a[href*="permalink.php"]')
    ).find((a) => !a.href.includes("comment_id="));

    if (!linkEl?.href) continue;

    const text = (article.innerText || "").trim();
    if (!text) continue;

    let id = null;
    try {
      const url = new URL(linkEl.href);
      id = url.pathname;
    } catch {
      id = linkEl.href;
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
