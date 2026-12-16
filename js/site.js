(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const toast = document.querySelector('[data-toast]');
  let toastTimer;

  root.classList.add('is-ready');

  document.querySelector('.skip-link')?.addEventListener('click', () => {
    window.requestAnimationFrame(() => {
      document.querySelector('#main-content')?.focus({ preventScroll: true });
    });
  });

  const showToast = (message) => {
    if (!toast) return;

    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2600);
  };

  const logoButton = document.querySelector('[data-logo-button]');
  const finalLogoPath = document.querySelector('.logo-piece-4 path');
  let logoClicks = 0;
  let clickResetTimer;
  let replayFallbackTimer;
  let partyTimer;

  const finishLogoReplay = () => {
    window.clearTimeout(replayFallbackTimer);
    logoButton?.classList.remove('is-replaying');
  };

  finalLogoPath?.addEventListener('animationend', (event) => {
    if (event.animationName === 'logo-ink-replay') finishLogoReplay();
  });

  // Warm the clay path while the triple-tap is still in flight: tap one opens
  // the CDN connection, tap two starts fetching three.js — so tap three
  // usually morphs instantly. Costs nothing unless someone taps the logo.
  const warmClayEgg = () => {
    if (reducedMotion.matches) return;
    if (logoClicks === 1 && !document.querySelector('[data-clay-preconnect]')) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = 'https://cdn.jsdelivr.net';
      link.crossOrigin = 'anonymous';
      link.setAttribute('data-clay-preconnect', '');
      document.head.append(link);
    }
    if (logoClicks === 2) loadClayEgg().catch(() => {});
  };

  const registerLogoTap = () => {
    logoClicks += 1;
    window.clearTimeout(clickResetTimer);
    clickResetTimer = window.setTimeout(() => {
      logoClicks = 0;
    }, 1500);

    if (logoClicks < 3) {
      warmClayEgg();
      return;
    }

    logoClicks = 0;
    toggleClayEgg();
  };

  logoButton?.addEventListener('click', (event) => {
    // A long-press already opened Lucky Links; it is not a tap.
    if (longPressed && event.detail) {
      longPressed = false;
      return;
    }
    // Mid-game, pieces are dragged by pointer; a keyboard press sends one home.
    if (catchGame) {
      if (event.detail === 0) catchGame.homeNext?.();
      return;
    }
    // A tap on the clay silhouette also lands here (the canvas doesn't catch
    // pointer events); the egg already counted that physical tap.
    if (Date.now() - lastClayTap < 350) return;

    if (!clayActive) {
      window.clearTimeout(replayFallbackTimer);
      logoButton.classList.remove('is-replaying');

      if (!reducedMotion.matches) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            if (catchGame || clayActive) return;
            logoButton.classList.add('is-replaying');
            replayFallbackTimer = window.setTimeout(finishLogoReplay, 1400);
          });
        });
      }
    }

    registerLogoTap();
  });

  const logoParty = (message = 'Triple blum unlocked. Very productive.') => {
    if (!reducedMotion.matches) {
      window.clearTimeout(partyTimer);
      document.body.classList.remove('logo-party');
      window.requestAnimationFrame(() => {
        document.body.classList.add('logo-party');
        partyTimer = window.setTimeout(() => {
          document.body.classList.remove('logo-party');
        }, 650);
      });
    }
    showToast(message);
  };

  // Triple blum: the flat logo morphs into 3D clay in place (borrowed from
  // jordanrblum.com's hero); triple again to morph back. Falls back to the
  // classic party pulse when motion is reduced or three.js can't load/run.
  const logoPanel = document.querySelector('.logo-panel');
  const logoExit = document.querySelector('.logo-exit');
  const film = document.querySelector('.film-strip');
  const grain = film.querySelector('[data-grain-hint]');
  const play = film.querySelector('[data-catch]');
  const stage = document.querySelector('[data-link-stage]');
  const footer = document.querySelector('.site-footer');
  let clayEggPromise;
  let clayActive = false;
  let lastClayTap = 0;

  const loadClayEgg = () => {
    clayEggPromise ??= import('./clay-mark.js')
      .then(({ mountClayMark }) => {
        const mark = document.querySelector('.brand-mark');
        if (!mark || !logoPanel) throw new Error('no mark');
        return mountClayMark(logoPanel, mark, {
          onTap: () => {
            lastClayTap = Date.now();
            registerLogoTap();
          },
        });
      })
      .catch((error) => {
        clayEggPromise = undefined;
        throw error;
      });
    return clayEggPromise;
  };

  const toggleClayEgg = () => {
    if (!clayActive && (reducedMotion.matches || !logoPanel)) {
      logoParty();
      return;
    }

    loadClayEgg().then(
      (egg) => {
        if (catchGame) return;
        clayActive = !clayActive;
        logoExit.hidden = !clayActive;
        play.disabled = clayActive;
        if (clayActive) {
          finishLogoReplay();
          egg.morphIn();
          logoPanel.classList.add('is-clay');
          showToast('Clay mode. Grab it.');
        } else {
          logoPanel.classList.remove('is-clay');
          egg.morphOut();
        }
      },
      () => logoParty(),
    );
  };

  const restoreLogo = () => {
    if (clayActive) toggleClayEgg();
    catchGame?.stop?.();
    if (document.activeElement === logoExit) logoButton.focus({ preventScroll: true });
  };
  logoExit.addEventListener('click', restoreLogo);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) restoreLogo();
  });

  // Long-press remains a shortcut to the discoverable link slot machine.
  // Short taps keep counting toward the clay egg; a long press consumes its click.
  let pressTimer;
  let pressOrigin = [0, 0];
  let longPressed = false;

  const startPress = (x, y) => {
    window.clearTimeout(pressTimer);
    longPressed = false;
    if (clayActive || catchGame) return;
    pressOrigin = [x, y];
    pressTimer = window.setTimeout(() => {
      longPressed = true;
      document.dispatchEvent(new CustomEvent('blum:open-luck', { detail: { from: logoButton } }));
    }, 600);
  };
  const cancelPress = () => window.clearTimeout(pressTimer);

  logoButton?.addEventListener('pointerdown', (event) => {
    if (event.isPrimary && event.button === 0) startPress(event.clientX, event.clientY);
  });
  logoButton?.addEventListener('pointermove', (event) => {
    if (Math.hypot(event.clientX - pressOrigin[0], event.clientY - pressOrigin[1]) > 10) cancelPress();
  });
  ['pointerup', 'pointercancel', 'keyup'].forEach((type) => logoButton?.addEventListener(type, cancelPress));
  logoButton?.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) startPress(0, 0);
  });
  // phones open a context menu on long-press; Lucky Links owns that gesture
  logoButton?.addEventListener('contextmenu', (event) => event.preventDefault());

  // The strip, bbb and shake all enter the same puzzle.
  let catchGame = null;

  const startCatch = () => {
    if (catchGame || clayActive || !logoPanel || document.querySelector('dialog[open]')) return;
    cancelPress();
    const returnTo = document.activeElement;
    logoClicks = 0;
    catchGame = { stop: () => { catchGame = null; } };
    const pending = catchGame;
    finishLogoReplay();
    import('./catch-letters.js?v=799bb57').then(
      ({ catchLetters }) => {
        if (catchGame !== pending) return;
        if (document.querySelector('dialog[open]')) {
          catchGame = null;
          return;
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        stage.inert = true;
        footer.inert = true;
        logoExit.hidden = false;
        logoPanel.classList.add('is-catching');
        logoButton.setAttribute('aria-label', 'Return a letter');
        logoButton.focus({ preventScroll: true });
        catchGame = catchLetters(document.querySelector('.brand-mark'), {
          onWin: () => logoParty('Rebuilt. blumblumblum, good as new.'),
          onEnd: () => {
            catchGame = null;
            logoPanel.classList.remove('is-catching');
            logoExit.hidden = true;
            stage.inert = false;
            footer.inert = false;
            toast.classList.remove('is-visible');
            logoButton.removeAttribute('aria-label');
            if (returnTo instanceof HTMLButtonElement) returnTo.focus({ preventScroll: true });
          },
        });
        showToast('Tap or drag the letters home.');
      },
      () => {
        if (catchGame !== pending) return;
        catchGame = null;
        showToast('Couldn’t load the letters. Try again.');
      },
    );
  };

  // Measure alternating peaks rather than the change between adjacent samples.
  const shake = document.querySelector('[data-shake]');
  const askForMotion = window.DeviceMotionEvent?.requestPermission;
  let sensorTimer;
  let gravity;
  let peak;
  const complete = sample => sample && [sample.x, sample.y, sample.z].every(Number.isFinite);
  const onMotion = ({ acceleration, accelerationIncludingGravity }) => {
    const linear = complete(acceleration);
    const sample = linear ? acceleration : accelerationIncludingGravity;
    if (!complete(sample)) return;
    window.clearTimeout(sensorTimer);
    if (document.hidden || catchGame || clayActive) {
      peak = gravity = null;
      return;
    }
    const now = performance.now();
    const values = [sample.x, sample.y, sample.z];
    if (!linear) {
      gravity ??= values.slice();
      values.forEach((value, i) => {
        gravity[i] += (value - gravity[i]) * 0.12;
        values[i] -= gravity[i];
      });
    }
    const axis = values.reduce((best, v, i) => Math.abs(v) > Math.abs(values[best]) ? i : best, 0);
    const value = values[axis];
    if (Math.abs(value) < 8) return;
    const gap = peak ? now - peak.time : Infinity;
    if (gap < 65) return;
    const reverse = gap < 420 && peak.axis === axis && value * peak.value < 0;
    if (gap < 420 && !reverse) return;
    peak = { time: now, axis, value, count: reverse ? peak.count + 1 : 1 };
    if (peak.count === 3) {
      peak = null;
      startCatch();
    }
  };
  const stopShake = () => {
    window.clearTimeout(sensorTimer);
    window.removeEventListener('devicemotion', onMotion);
    shake.setAttribute('aria-pressed', 'false');
    gravity = peak = null;
  };
  const unavailable = () => {
    stopShake();
    showToast('Motion unavailable. Slide the film sideways to play.');
  };
  shake.hidden = !askForMotion && !(window.DeviceMotionEvent && navigator.maxTouchPoints);
  shake.addEventListener('click', async () => {
    if (shake.getAttribute('aria-pressed') === 'true') {
      stopShake();
      showToast('Shake off.');
      return;
    }
    try {
      if (askForMotion && await askForMotion.call(window.DeviceMotionEvent) !== 'granted') {
        unavailable();
        return;
      }
      shake.setAttribute('aria-pressed', 'true');
      window.addEventListener('devicemotion', onMotion);
      sensorTimer = window.setTimeout(unavailable, 3500);
      showToast('Shake side to side to drop the letters.');
    } catch {
      unavailable();
    }
  });

  const saveDarkroom = (enabled) => {
    try {
      localStorage.setItem('blum-darkroom', enabled ? 'on' : 'off');
    } catch (error) {
      // The visual toggle does not depend on storage being available.
    }
  };

  const toggleDarkroom = () => {
    const enabled = root.dataset.darkroom !== 'on';

    if (enabled) {
      root.dataset.darkroom = 'on';
    } else {
      delete root.dataset.darkroom;
    }

    grain.setAttribute('aria-checked', String(enabled));
    saveDarkroom(enabled);
    showToast(enabled ? 'Darkroom mode developed.' : 'Back into the daylight.');
  };

  let keywordBuffer = '';
  let bPresses = 0;
  let lastB = 0;
  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const isTyping = target instanceof HTMLElement && (
      target.isContentEditable ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT'
    );

    if (isTyping || event.isComposing || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length !== 1 || document.querySelector('dialog[open]')) return;

    const key = event.key.toLowerCase();
    const now = Date.now();
    bPresses = key === 'b' && now - lastB < 450 ? bPresses + 1 : Number(key === 'b');
    lastB = now;
    if (bPresses === 3) {
      bPresses = 0;
      startCatch();
    }

    keywordBuffer = `${keywordBuffer}${key}`.slice(-12);
    if (keywordBuffer.endsWith('grain')) {
      keywordBuffer = '';
      toggleDarkroom();
    }
  });

  film.hidden = false;
  grain.setAttribute('aria-checked', String(root.dataset.darkroom === 'on'));
  grain.addEventListener('click', toggleDarkroom);
  play.addEventListener('click', startCatch);

  // Let vertical touch scroll normally. Only a sideways pull owns the click.
  function pullSideways(target, artwork, activate) {
    let pull;
    let suppress = false;
    const reset = () => {
      pull = null;
      artwork.style.removeProperty('translate');
    };
    target.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppress = false;
      if (clayActive || catchGame) return;
      event.target.closest('button')?.setPointerCapture(event.pointerId);
      pull = { x: event.clientX, y: event.clientY, id: event.pointerId };
    });
    target.addEventListener('pointermove', event => {
      if (pull?.id !== event.pointerId) return;
      const dx = event.clientX - pull.x;
      const dy = event.clientY - pull.y;
      if (!suppress && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return reset();
      if (!suppress && Math.abs(dx) < 8) return;
      suppress = true;
      if (!reducedMotion.matches) artwork.style.translate = Math.max(-18, Math.min(18, dx * 0.35)) + 'px';
    });
    target.addEventListener('pointerup', event => {
      if (pull?.id !== event.pointerId) return;
      const dx = event.clientX - pull.x;
      const dy = event.clientY - pull.y;
      reset();
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) && (target !== logoButton || !longPressed)) activate();
    });
    target.addEventListener('pointercancel', reset);
    target.addEventListener('lostpointercapture', event => {
      if (event.pointerId === pull?.id) reset();
    });
    target.addEventListener('click', event => {
      if (suppress && event.detail) event.stopImmediatePropagation();
      suppress = false;
    }, true);
  }
  pullSideways(film, film, startCatch);
  pullSideways(logoButton, document.querySelector('.brand-mark'), toggleClayEgg);

  const playlistOpen = document.querySelector('[data-playlist-open]');
  const playlistDialog = document.querySelector('#playlist-dialog');
  const playlistClose = document.querySelector('[data-playlist-close]');
  const playlistFrame = document.querySelector('[data-playlist-frame]');
  const embedLoading = document.querySelector('[data-embed-loading]');

  const loadPlaylist = () => {
    if (!(playlistFrame instanceof HTMLIFrameElement) || playlistFrame.hasAttribute('src')) return;

    const source = playlistFrame.dataset.src;
    if (source) playlistFrame.src = source;
  };

  if (
    playlistOpen instanceof HTMLAnchorElement &&
    playlistDialog instanceof HTMLElement &&
    typeof playlistDialog.showModal === 'function'
  ) {
    playlistOpen.setAttribute('aria-haspopup', 'dialog');
    playlistOpen.setAttribute('aria-controls', playlistDialog.id);
    playlistOpen.setAttribute('aria-expanded', 'false');

    playlistOpen.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      loadPlaylist();
      playlistOpen.setAttribute('aria-expanded', 'true');
      playlistDialog.showModal();
    });

    playlistClose?.addEventListener('click', () => {
      playlistDialog.close();
    });

    playlistDialog.addEventListener('click', (event) => {
      if (event.target === playlistDialog) playlistDialog.close();
    });

    playlistDialog.addEventListener('close', () => {
      playlistOpen.setAttribute('aria-expanded', 'false');
      if (playlistFrame instanceof HTMLIFrameElement) {
        playlistFrame.removeAttribute('src');
        playlistFrame.classList.remove('is-loaded');
        embedLoading?.classList.remove('is-hidden');
      }
      window.requestAnimationFrame(() => playlistOpen.focus({ preventScroll: true }));
    });
  }

  playlistFrame?.addEventListener('load', () => {
    if (!(playlistFrame instanceof HTMLIFrameElement) || !playlistFrame.src.startsWith('https://open.spotify.com/')) return;
    playlistFrame.classList.add('is-loaded');
    embedLoading?.classList.add('is-hidden');
  });

  console.info('%cblumblumblum', 'color:#9c4037;font-weight:700;font-size:14px');
  console.info('There are a few tiny secrets here. Start with “grain”.');
})();
