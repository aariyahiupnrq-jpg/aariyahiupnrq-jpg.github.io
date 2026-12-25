/* Initialises the AvatarFollow frame engine for avatars inside this site.
 *
 * The heavy lifting lives in avatar-follow.js: preloaded frame images are
 * swapped on one <img>, driven by the pointer direction. This wrapper keeps
 * the site-level behaviours: reduced-motion fallback, touch release, window
 * blur and idle recentering.
 */
(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const IDLE_RESET_MS = 2600;

  function mount(element) {
    if (element.__avatarMounted) return;
    const image = element.querySelector(".avatar-follow-image");
    if (!image || typeof window.AvatarFollow !== "function") return;
    element.__avatarMounted = true;

    const avatar = new window.AvatarFollow(image, {
      mainPattern: "assets/avatar-follow/frames/main/f{n}.webp",
      arcPattern: "assets/avatar-follow/frames/arc/a{n}.webp",
      nose: { x: 0.4991, y: 0.5374 },
      srcW: 340,
      srcH: 340,
      objectPosition: { x: 0.5, y: 0.18 },
      deadZone: 14,
      reach: 170,
    });

    let idleTimer = 0;
    const reset = () => {
      window.clearTimeout(idleTimer);
      avatar.recenter();
    };
    const noteActivity = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(reset, IDLE_RESET_MS);
    };

    window.addEventListener("pointermove", noteActivity, { passive: true });
    window.addEventListener("touchmove", noteActivity, { passive: true });
    window.addEventListener("blur", reset);
    document.documentElement.addEventListener("mouseleave", reset);
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") reset();
    }, { passive: true });
    window.addEventListener("touchend", reset, { passive: true });
    window.addEventListener("touchcancel", reset, { passive: true });

    element.classList.add("is-avatar-ready");
    element.__avatarFollow = avatar;
  }

  function scan() {
    document.querySelectorAll("[data-avatar-follow]").forEach(mount);
  }

  if (reduceMotion) {
    window.CartoonAvatar = { scan() {} };
    return;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan);
  else scan();

  window.CartoonAvatar = { scan };
})();
