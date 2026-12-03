'use strict';

// ==========================================
// ALBUM ẢNH — SLIDER / CAROUSEL
// ==========================================

// Use $ and $$ from window.__weddingHelpers (declared in helpers.js)
// Thu thập danh sách ảnh trong Album
// `src` giữ bản full-size (data-img = *-lg.webp) cho lightbox; các thumbnail/preview
// trong lightbox tự suy ra bản nén nhỏ *-sm.webp từ src (xem lightbox.js).
const galleryPhotos = $$('.photo').map((btn, index) => {
  const img = $('img', btn);
  return {
    src: btn.dataset.img || (img ? img.src : ''),
    alt: img ? img.alt : `Khoảnh khắc ngày cưới ${index + 1}`
  };
});

const gallerySlider = $('#gallerySlider');
const galleryTrack = $('#galleryTrack');
const galleryCounter = $('#galleryCounter');
const gallerySlides = $$('.photo');
const galleryReducedMotion = window.__weddingHelpers.prefersReducedMotion;
const galleryMobile = window.matchMedia('(max-width: 768px)');
const galleryFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
let galleryVisualSlides = gallerySlides;
let galleryAutoSlideTimeout = null;
let galleryScrollTimeout = null;
let galleryPresentationFrame = null;
let galleryDragStartX = 0;
let galleryDragStartY = 0;
let galleryDragStartScrollLeft = 0;
let galleryDragPointerId = null;
let galleryIsDragging = false;
let galleryRingIndex = 0;
let galleryRingDragOffset = 0;
let galleryRingRequestId = 0;
let galleryIsVisible = false;
let galleryIgnoreNextClick = false;
let galleryLastActivePhotoIndex = null;
let galleryTransitionVariant = 0;
let galleryCurrentView = 'dome';
let galleryRingWasInitialized = false;
let galleryTransitionCleanup = null;
let galleryTransitionSlide = null;
const galleryTransitionNames = ['soft', 'lift', 'focus', 'film'];

// Đánh dấu ảnh đã tải xong để CSS tắt hiệu ứng shimmer placeholder.
// Gắn ngay từ đầu vì ảnh có thể đã load từ cache trước khi script chạy.
function markGalleryImgLoaded(img) {
  if (!img || img.dataset.loaded === 'true') return;
  if (img.complete && img.naturalWidth > 0) {
    img.dataset.loaded = 'true';
  } else {
    img.addEventListener('load', () => { img.dataset.loaded = 'true'; }, { once: true });
    img.addEventListener('error', () => { img.dataset.loaded = 'error'; }, { once: true });
  }
}

function warmGalleryImages(centerIndex = galleryRingIndex) {
  const count = gallerySlides.length;
  if (!count) return;

  gallerySlides.forEach((slide, index) => {
    const img = $('img', slide);
    if (!img) return;

    const rawDistance = Math.abs(index - centerIndex);
    const distance = Math.min(rawDistance, count - rawDistance);
    // Ring items are transformed off-screen, so native lazy loading may not
    // start until after a transition. Use only the small thumbnails here.
    img.loading = 'eager';
    if ('fetchPriority' in img) img.fetchPriority = distance <= 1 ? 'high' : 'low';
    markGalleryImgLoaded(img);
    if (distance > 2) return;

    if (typeof img.decode === 'function' && img.dataset.decodeReady !== 'true' && img.dataset.decodePending !== 'true') {
      img.dataset.decodePending = 'true';
      img.decode().then(() => {
        img.dataset.decodeReady = 'true';
        delete img.dataset.decodePending;
        markGalleryImgLoaded(img);
      }).catch(() => {
        delete img.dataset.decodePending;
      });
    }
  });
}

function waitForGalleryImage(index) {
  const img = $('img', gallerySlides[index]);
  if (!img) return Promise.resolve();
  img.loading = 'eager';

  if (img.complete) {
    if (img.naturalWidth > 0 && typeof img.decode === 'function') return img.decode().catch(() => {});
    return Promise.resolve();
  }
  if (typeof img.decode === 'function') return img.decode().catch(() => {});
  return new Promise(resolve => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

$$('.photo img').forEach(markGalleryImgLoaded);
new MutationObserver(mutations => {
  mutations.forEach(m => m.addedNodes.forEach(node => {
    if (node.nodeType !== 1) return;
    if (node.matches?.('.photo img')) markGalleryImgLoaded(node);
    node.querySelectorAll?.('.photo img').forEach(markGalleryImgLoaded);
  }));
}).observe(document.body, { childList: true, subtree: true });

function animateGallerySlide(slide) {
  // Ring đã có chuyển động 3D trên từng card; tránh transform animation lồng
  // trên img vì iOS Safari có thể co ảnh về góc khi chuyển slide.
  if (!slide || galleryReducedMotion.matches || galleryTrack?.classList.contains('is-ring')) return;
  const variant = galleryTransitionNames[galleryTransitionVariant % galleryTransitionNames.length];
  galleryTransitionVariant += 1;
  clearTimeout(galleryTransitionCleanup);
  galleryTransitionSlide?.classList.remove('is-entering');
  galleryTransitionSlide = slide;
  slide.dataset.transition = variant;
  slide.classList.remove('is-entering');
  // Restart the short entrance animation when a slide becomes active again.
  void slide.offsetWidth;
  slide.classList.add('is-entering');
  galleryTransitionCleanup = setTimeout(() => {
    slide.classList.remove('is-entering');
    if (galleryTransitionSlide === slide) galleryTransitionSlide = null;
  }, 850);
}

function getGalleryActiveSlideIndex() {
  if (!galleryTrack || galleryVisualSlides.length === 0) return 0;
  if (galleryTrack.classList.contains('is-ring')) return galleryRingIndex;
  const trackCenter = galleryTrack.getBoundingClientRect().left + galleryTrack.clientWidth / 2;
  return galleryVisualSlides.reduce((closestIndex, slide, index) => {
    const currentDistance = Math.abs(slide.getBoundingClientRect().left + slide.offsetWidth / 2 - trackCenter);
    const closestSlide = galleryVisualSlides[closestIndex];
    const closestDistance = Math.abs(closestSlide.getBoundingClientRect().left + closestSlide.offsetWidth / 2 - trackCenter);
    return currentDistance < closestDistance ? index : closestIndex;
  }, 0);
}

function toPhotoIndex(slideIndex) {
  if (galleryTrack?.classList.contains('is-ring')) {
    return ((slideIndex % galleryPhotos.length) + galleryPhotos.length) % galleryPhotos.length;
  }
  if (slideIndex === 0) return galleryPhotos.length - 1;
  if (slideIndex === galleryPhotos.length + 1) return 0;
  return (slideIndex - 1 + galleryPhotos.length) % galleryPhotos.length;
}

function getGalleryActiveIndex() {
  return galleryPhotos.length ? toPhotoIndex(getGalleryActiveSlideIndex()) : 0;
}

function updateGalleryRingPresentation(dragOffset = 0) {
  const count = galleryVisualSlides.length;
  const first = galleryVisualSlides[0];
  if (!count || !first) return;

  const width = first.offsetWidth || galleryTrack.clientWidth * 0.68;
  const radius = Math.min(width * 2.35, 1500);
  const stepAngle = Math.min(360 / count, 40);

  galleryVisualSlides.forEach((slide, index) => {
    let offset = index - galleryRingIndex - dragOffset;
    if (offset > count / 2) offset -= count;
    if (offset < -count / 2) offset += count;

    const distance = Math.abs(offset);
    const angle = offset * stepAngle;
    const radians = angle * Math.PI / 180;
    const x = Math.sin(radians) * radius;
    const z = (Math.cos(radians) - 1) * radius;
    // Hiệu ứng VÒM 3D: ảnh càng xa tâm càng được nâng cao dọc mặt cong vòm.
    const domeHeight = Math.min(width * 0.42, 300);
    const y = -(1 - Math.cos(radians * 1.35)) * domeHeight;
    const scale = distance < 0.5 ? 1 : Math.max(0.62, 1 - distance * 0.16);

    slide.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(-angle * 0.72).toFixed(2)}deg) rotateX(${(-Math.sin(radians) * 4).toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    slide.style.opacity = String(Math.max(0, 1 - distance * 0.28));
    slide.style.zIndex = String(100 - Math.round(distance * 10));
    slide.style.visibility = distance <= 1.6 ? 'visible' : 'hidden';
    slide.setAttribute('aria-hidden', distance > 0.5 ? 'true' : 'false');
    slide.tabIndex = distance <= 0.5 ? 0 : -1;
  });
}

function updateGalleryPresentation() {
  if (!galleryTrack || galleryVisualSlides.length === 0) return;
  if (galleryTrack.classList.contains('is-ring')) {
    updateGalleryRingPresentation(galleryRingDragOffset);
    return;
  }
  if (galleryReducedMotion.matches || galleryTrack.classList.contains('is-grid')) return;
  if (galleryTrack.classList.contains('is-film') && galleryReducedMotion.matches) return;
  const trackCenter = galleryTrack.scrollLeft + galleryTrack.clientWidth / 2;

  galleryVisualSlides.forEach(slide => {
    const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
    const offset = (slideCenter - trackCenter) / Math.max(slide.offsetWidth, galleryTrack.clientWidth * 0.42);
    const distance = Math.min(Math.abs(offset), 1.25);
    slide.style.setProperty('--gallery-rotate', `${(-offset * 18).toFixed(2)}deg`);
    slide.style.setProperty('--gallery-scale', (1 - distance * 0.075).toFixed(3));
    slide.style.setProperty('--gallery-z', `${(-distance * 34).toFixed(1)}px`);
    slide.style.setProperty('--gallery-opacity', (1 - distance * 0.16).toFixed(3));
  });
}

function updateGalleryCounter() {
  if (!galleryCounter || galleryPhotos.length === 0) return;
  const activeSlideIndex = getGalleryActiveSlideIndex();
  const activeIndex = toPhotoIndex(activeSlideIndex);
  if (galleryLastActivePhotoIndex !== null && activeIndex !== galleryLastActivePhotoIndex) {
    animateGallerySlide(galleryVisualSlides[activeSlideIndex]);
  }
  galleryLastActivePhotoIndex = activeIndex;
  galleryCounter.textContent = `${activeIndex + 1} / ${galleryPhotos.length}`;
  galleryVisualSlides.forEach((slide, index) => {
    const photoIndex = toPhotoIndex(index);
    slide.setAttribute('aria-label', `Ảnh ${photoIndex + 1} trên ${galleryPhotos.length}: ${galleryPhotos[photoIndex].alt}`);
    slide.classList.toggle('is-active', index === activeSlideIndex);
    slide.setAttribute('aria-current', index === activeSlideIndex ? 'true' : 'false');

    let caption = $('.photo-caption', slide);
    if (!caption) {
      caption = document.createElement('span');
      caption.className = 'photo-caption';
      caption.setAttribute('aria-hidden', 'true');
      slide.append(caption);
    }
    caption.textContent = galleryPhotos[photoIndex].alt;
  });
}

function goToGallerySlide(index) {
  if (!galleryTrack || gallerySlides.length < 2 || galleryPhotos.length < 2 || !Number.isFinite(index)) return;
  if (galleryTrack.classList.contains('is-ring')) {
    const targetIndex = ((Math.round(index) % gallerySlides.length) + gallerySlides.length) % gallerySlides.length;
    const requestId = ++galleryRingRequestId;
    warmGalleryImages(targetIndex);
    waitForGalleryImage(targetIndex).then(() => {
      if (requestId !== galleryRingRequestId) return;
      galleryRingIndex = targetIndex;
      galleryRingDragOffset = 0;
      updateGalleryPresentation();
      updateGalleryCounter();
    });
    return;
  }
  // Chế độ lưới / cuộn phim: không có vòng lặp clone nên tính index trực tiếp.
  if (galleryTrack.classList.contains('is-grid') || galleryTrack.classList.contains('is-film')) {
    const count = gallerySlides.length;
    const targetIndex = ((Math.trunc(index) % count) + count) % count;
    const slide = gallerySlides[targetIndex];
    if (!slide) return;
    const left = slide.offsetLeft - (galleryTrack.clientWidth - slide.offsetWidth) / 2;
    galleryTrack.scrollTo({
      left: Math.max(0, left),
      behavior: galleryReducedMotion.matches ? 'auto' : 'smooth'
    });
    updateGalleryPresentation();
    updateGalleryCounter();
    return;
  }
  const activeSlideIndex = getGalleryActiveSlideIndex();
  const activeIndex = toPhotoIndex(activeSlideIndex);
  const step = index - activeIndex;
  const targetPhotoIndex = ((Math.trunc(index) % galleryPhotos.length) + galleryPhotos.length) % galleryPhotos.length;
  let targetSlideIndex = targetPhotoIndex + 1;

  if (step === 1 && activeSlideIndex === galleryPhotos.length) {
    targetSlideIndex = galleryPhotos.length + 1;
  } else if (step === -1 && activeSlideIndex === 1) {
    targetSlideIndex = 0;
  }

  const slide = galleryVisualSlides[targetSlideIndex];
  if (!slide) return;
  const left = slide.offsetLeft - (galleryTrack.clientWidth - slide.clientWidth) / 2;
  galleryTrack.scrollTo({
    left,
    behavior: galleryReducedMotion.matches ? 'auto' : 'smooth'
  });
  updateGalleryPresentation();
  updateGalleryCounter();
}

function normalizeGalleryLoop() {
  if (!galleryTrack || galleryVisualSlides.length === 0) return;

  const activeSlideIndex = getGalleryActiveSlideIndex();
  let targetSlideIndex = activeSlideIndex;
  if (galleryVisualSlides.length === galleryPhotos.length + 2) {
    targetSlideIndex = activeSlideIndex === 0
      ? galleryPhotos.length
      : activeSlideIndex === galleryPhotos.length + 1
        ? 1
        : activeSlideIndex;
  }

  const slide = galleryVisualSlides[targetSlideIndex];
  if (!slide) return;

  // Bù sai lệch thực tế sau smooth scroll + scroll-snap để tâm không trôi dần.
  const trackRect = galleryTrack.getBoundingClientRect();
  const slideRect = slide.getBoundingClientRect();
  const delta = (slideRect.left + slideRect.width / 2) - (trackRect.left + trackRect.width / 2);
  const isLoopClone = targetSlideIndex !== activeSlideIndex;
  if (!isLoopClone && Math.abs(delta) < 0.5) return;

  galleryTrack.style.scrollBehavior = 'auto';
  galleryTrack.style.scrollSnapType = 'none';
  galleryTrack.scrollLeft += delta;
  requestAnimationFrame(() => {
    galleryTrack.style.removeProperty('scroll-snap-type');
    galleryTrack.style.removeProperty('scroll-behavior');
  });
}

function stopGalleryAutoplay() {
  clearTimeout(galleryAutoSlideTimeout);
  galleryAutoSlideTimeout = null;
}

function scheduleGalleryAutoplay() {
  stopGalleryAutoplay();
  if (
    !gallerySlider ||
    !galleryIsVisible ||
    galleryReducedMotion.matches ||
    document.hidden ||
    (galleryFinePointer.matches && gallerySlider.matches(':hover')) ||
    (gallerySlider.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) ||
galleryPhotos.length < 2
  ) return;

  galleryAutoSlideTimeout = setTimeout(() => {
    goToGallerySlide(getGalleryActiveIndex() + 1);
    scheduleGalleryAutoplay();
  }, 3000);
}

setLightboxAutoplayControls({ stop: stopGalleryAutoplay, schedule: scheduleGalleryAutoplay });
// Đồng bộ danh sách ảnh cho lightbox (lightbox.js giữ mảng photos riêng của nó)
window.__weddingLightbox.setLightboxPhotos(galleryPhotos);

// Prefetch ảnh full-size theo trình tự sau khi trang đã ổn định (3s sau load),
// giúp khi khách bấm vào ảnh thì lightbox hiển thị gần như tức thì, không phải chờ tải.
(function prefetchGalleryFullImages() {
  const runPrefetch = () => {
    // Giữ băng thông trên mobile WebView cho thumbnail của ring.
    if (galleryMobile.matches) return;
    const queue = galleryPhotos.slice();
    const next = () => {
      const p = queue.shift();
      if (!p) return;
      const im = new Image();
      im.decoding = 'async';
      im.onload = im.onerror = () => setTimeout(next, 250);
      im.src = p.src;
    };
    next();
  };
  if (document.readyState === 'complete') setTimeout(runPrefetch, 3000);
  else window.addEventListener('load', () => setTimeout(runPrefetch, 3000), { once: true });
})();

function initGallery() {
  if (!gallerySlider || !galleryTrack) return;

  initGalleryViewSwitch();
  activateGalleryView('dome');

  galleryVisualSlides.forEach((slide, index) => {
    const photoIndex = toPhotoIndex(index);
    slide.dataset.galleryIndex = String(photoIndex);
    slide.setAttribute('aria-label', `Ảnh ${photoIndex + 1} trên ${galleryPhotos.length}: ${galleryPhotos[photoIndex].alt}`);
  });

  // Đánh dấu slide đang active để CSS chạy hiệu ứng lơ lửng giữa không trung.
  const syncFloatingState = () => {
    galleryVisualSlides.forEach((slide, index) => {
      slide.classList.toggle('is-floating', galleryTrack.classList.contains('is-ring') && index === galleryRingIndex);
    });
  };
  const originalUpdateCounter = updateGalleryCounter;
  updateGalleryCounter = function () {
    originalUpdateCounter();
    syncFloatingState();
  };

  galleryTrack.addEventListener('click', event => {
    const button = event.target.closest('.photo');
    if (!button || !galleryTrack.contains(button)) return;
    if (galleryIgnoreNextClick) {
      galleryIgnoreNextClick = false;
      return;
    }
    // Lấy index từ danh sách slide trực tiếp để tránh NaN nếu thiếu dataset
    const slideIndex = galleryVisualSlides.indexOf(button);
    if (slideIndex === -1) return;
    if (galleryTrack.classList.contains('is-ring')) {
      if (slideIndex !== galleryRingIndex) {
        goToGallerySlide(slideIndex);
        scheduleGalleryAutoplay();
      } else {
        openLightbox(toPhotoIndex(slideIndex), button);
      }
      return;
    }
    if (galleryMobile.matches && slideIndex !== getGalleryActiveSlideIndex()) {
      goToGallerySlide(toPhotoIndex(slideIndex));
      scheduleGalleryAutoplay();
      return;
    }
    openLightbox(toPhotoIndex(slideIndex), button);
  });

  galleryTrack.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToGallerySlide(getGalleryActiveIndex() - 1);
      scheduleGalleryAutoplay();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToGallerySlide(getGalleryActiveIndex() + 1);
      scheduleGalleryAutoplay();
    }
  });

  $('#galleryPrev')?.addEventListener('click', () => {
    goToGallerySlide(getGalleryActiveIndex() - 1);
    scheduleGalleryAutoplay();
  });
  $('#galleryNext')?.addEventListener('click', () => {
    goToGallerySlide(getGalleryActiveIndex() + 1);
    scheduleGalleryAutoplay();
  });

  galleryTrack.addEventListener('scroll', () => {
    stopGalleryAutoplay();
    if (galleryPresentationFrame === null) {
      galleryPresentationFrame = requestAnimationFrame(() => {
        updateGalleryPresentation();
        galleryPresentationFrame = null;
      });
    }
    clearTimeout(galleryScrollTimeout);
    galleryScrollTimeout = setTimeout(() => {
      normalizeGalleryLoop();
      updateGalleryCounter();
      scheduleGalleryAutoplay();
    }, 120);
  }, { passive: true });

  galleryTrack.addEventListener('pointerdown', event => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    galleryDragStartX = event.clientX;
    galleryDragStartY = event.clientY;
    galleryDragStartScrollLeft = galleryTrack.scrollLeft;
    galleryDragPointerId = event.pointerId;
    galleryIsDragging = false;
    stopGalleryAutoplay();
  });

  galleryTrack.addEventListener('pointermove', event => {
    if (event.pointerId !== galleryDragPointerId) return;
    const deltaX = event.clientX - galleryDragStartX;
    const deltaY = event.clientY - galleryDragStartY;

    if (!galleryIsDragging) {
      if (Math.abs(deltaX) < 7 && Math.abs(deltaY) < 7) return;
      if (Math.abs(deltaX) <= Math.abs(deltaY)) {
        galleryDragPointerId = null;
        scheduleGalleryAutoplay();
        return;
      }

      galleryIsDragging = true;
      galleryTrack.classList.add('is-dragging');
      galleryTrack.setPointerCapture(event.pointerId);
    }

    event.preventDefault();
    if (galleryTrack.classList.contains('is-ring')) {
      galleryRingDragOffset = -(deltaX / (galleryTrack.clientWidth || 1)) * 1.2;
      updateGalleryPresentation();
      return;
    }
    galleryTrack.scrollLeft = galleryDragStartScrollLeft - deltaX;
  });

  const finishGalleryDrag = event => {
    if (event.pointerId !== galleryDragPointerId) return;
    const wasDragging = galleryIsDragging;
    galleryDragPointerId = null;
    galleryIsDragging = false;
    galleryTrack.classList.remove('is-dragging');

    if (galleryTrack.hasPointerCapture(event.pointerId)) {
      galleryTrack.releasePointerCapture(event.pointerId);
    }

    if (wasDragging) {
      galleryIgnoreNextClick = true;
      setTimeout(() => { galleryIgnoreNextClick = false; }, 80);
      if (galleryTrack.classList.contains('is-ring')) {
        const offset = galleryRingDragOffset;
        if (Math.abs(offset) >= 0.2) {
          const steps = Math.max(1, Math.round(Math.abs(offset))) * Math.sign(offset);
          goToGallerySlide(galleryRingIndex + steps);
        } else {
          galleryRingDragOffset = 0;
          updateGalleryPresentation();
        }
      }
      updateGalleryCounter();
      scheduleGalleryAutoplay();
    } else {
      scheduleGalleryAutoplay();
    }
  };

  galleryTrack.addEventListener('pointerup', finishGalleryDrag);
  galleryTrack.addEventListener('pointercancel', finishGalleryDrag);

  gallerySlider.addEventListener('mouseenter', () => {
    if (galleryFinePointer.matches) stopGalleryAutoplay();
  });
  gallerySlider.addEventListener('mouseleave', () => {
    if (galleryFinePointer.matches) scheduleGalleryAutoplay();
  });
  gallerySlider.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) stopGalleryAutoplay();
  });
  gallerySlider.addEventListener('focusout', event => {
    const nextTarget = event.relatedTarget;
    if (!gallerySlider.contains(nextTarget) || !(nextTarget instanceof Element && nextTarget.matches(':focus-visible'))) {
      scheduleGalleryAutoplay();
    }
  });
  gallerySlider.addEventListener('pointerdown', stopGalleryAutoplay);
  galleryReducedMotion.addEventListener('change', () => {
    updateGalleryPresentation();
    scheduleGalleryAutoplay();
  });
  document.addEventListener('visibilitychange', scheduleGalleryAutoplay);
  const galleryVisibilityObserver = new IntersectionObserver(entries => {
    galleryIsVisible = entries.some(entry => entry.isIntersecting);
    if (galleryIsVisible) {
      scheduleGalleryAutoplay();
    } else {
      stopGalleryAutoplay();
    }
  }, { threshold: 0.1 });
  galleryVisibilityObserver.observe(gallerySlider);
  window.addEventListener('resize', () => {
    updateGalleryPresentation();
    updateGalleryCounter();
  });

  updateGalleryPresentation();
  updateGalleryCounter();
  scheduleGalleryAutoplay();
}

// ==========================================================
// CHUYỂN CHẾ ĐỘ XEM ALBUM: vòm 3D / lưới / cuộn phim
// ==========================================================

function applyGalleryInlineStyles(slide, { clear = false, transform = '', opacity = '', zIndex = '', visibility = '' } = {}) {
  if (clear) {
    slide.style.removeProperty('transform');
    slide.style.removeProperty('opacity');
    slide.style.removeProperty('z-index');
    slide.style.removeProperty('visibility');
    slide.removeAttribute('aria-hidden');
    slide.tabIndex = 0;
    return;
  }
  slide.style.transform = transform;
  slide.style.opacity = opacity;
  slide.style.zIndex = zIndex;
  slide.style.visibility = visibility;
}

function resetGalleryToDefaultLayout() {
  galleryVisualSlides.forEach(slide => {
    slide.classList.remove('is-floating');
    applyGalleryInlineStyles(slide, { clear: true });
  });
}

function activateGalleryView(view) {
  if (!galleryTrack || !galleryPhotos.length) return;
  const previousView = galleryCurrentView;
  galleryCurrentView = view;
  galleryTrack.classList.remove('is-ring', 'is-grid', 'is-film');

  if (view === 'dome') {
    if (!galleryRingWasInitialized) {
      galleryTrack.classList.add('is-ring');
      galleryRingWasInitialized = true;
      warmGalleryImages(galleryRingIndex);
    } else {
      galleryTrack.classList.add('is-ring');
    }
    galleryVisualSlides.forEach(slide => slide.classList.remove('is-clone'));
    galleryVisualSlides = gallerySlides;
    updateGalleryPresentation();
    updateGalleryCounter();
  } else if (view === 'grid') {
    resetGalleryToDefaultLayout();
    galleryVisualSlides = gallerySlides;
    galleryTrack.classList.add('is-grid');
    stopGalleryAutoplay();
    galleryVisualSlides.forEach(slide => slide.classList.remove('is-clone'));
  } else if (view === 'film') {
    resetGalleryToDefaultLayout();
    galleryVisualSlides = gallerySlides;
    galleryTrack.classList.add('is-film');
    stopGalleryAutoplay();
    galleryVisualSlides.forEach(slide => slide.classList.remove('is-clone'));
    // Đặt ảnh đầu tiên vào giữa khi bật chế độ cuộn phim.
    requestAnimationFrame(() => {
      const first = galleryVisualSlides[0];
      if (!first) return;
      galleryTrack.scrollLeft = Math.max(0, first.offsetLeft - (galleryTrack.clientWidth - first.offsetWidth) / 2);
      updateGalleryPresentation();
      updateGalleryCounter();
    });
  }

  // Đồng bộ trạng thái nút chuyển chế độ.
  $$('.gallery-view-btn').forEach(btn => {
    const isActive = btn.dataset.view === view;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
  void previousView;
}

function initGalleryViewSwitch() {
  $$('.gallery-view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      if (!view || view === galleryCurrentView) return;
      activateGalleryView(view);
      scheduleGalleryAutoplay();
    });
  });
}

window.__weddingGallery = { initGallery, activateGalleryView };

initGallery();
