/**
 * AI 4 GREEN - GLOBAL LOADING SYSTEM
 * Reusable loading utilities with mascot animation
 */

(function () {
    'use strict';

    // Configuration
    const CONFIG = {
        mascotUrl: 'https://i.postimg.cc/2yCnVxhZ/image.png',
        defaultMessage: 'Đang tải',
        defaultSubMessage: 'Vui lòng đợi trong giây lát...',
        autoHideDelay: 500, // Delay before auto-hiding on page load
        minDisplayTime: 800 // Minimum time to show loading (prevent flashing)
    };

    // Loading state
    let loadingElement = null;
    let loadingCount = 0;
    let loadingStartTime = 0;
    let isInitialized = false;

    /**
     * Initialize loading system
     */
    function initLoading() {
        if (isInitialized) return;

        // Create loading HTML structure
        const loadingHTML = `
      <div class="ai4g-loading-overlay" id="ai4gLoading">
        <div class="ai4g-loading-container">
          <div class="ai4g-loading-mascot">
            <div class="ai4g-loading-ring"></div>
            <img src="${CONFIG.mascotUrl}" alt="Loading..." />
            <div class="ai4g-loading-particles">
              <div class="ai4g-loading-particle"></div>
              <div class="ai4g-loading-particle"></div>
              <div class="ai4g-loading-particle"></div>
              <div class="ai4g-loading-particle"></div>
              <div class="ai4g-loading-particle"></div>
              <div class="ai4g-loading-particle"></div>
            </div>
          </div>
          <div class="ai4g-loading-text">${CONFIG.defaultMessage}</div>
          <div class="ai4g-loading-message">${CONFIG.defaultSubMessage}</div>
          <div class="ai4g-loading-progress">
            <div class="ai4g-loading-progress-bar"></div>
          </div>
        </div>
      </div>
    `;

        // Insert into DOM
        document.body.insertAdjacentHTML('beforeend', loadingHTML);
        loadingElement = document.getElementById('ai4gLoading');
        isInitialized = true;
    }

    /**
     * Show loading overlay
     * @param {Object} options - Loading options
     * @param {string} options.message - Loading message
     * @param {string} options.subMessage - Loading sub-message
     * @param {boolean} options.showProgress - Show progress bar
     * @param {number} options.progress - Progress percentage (0-100)
     */
    function showLoading(options = {}) {
        if (!isInitialized) {
            initLoading();
        }

        loadingCount++;

        if (loadingCount === 1) {
            loadingStartTime = Date.now();

            // Update messages if provided
            if (options.message) {
                const textEl = loadingElement.querySelector('.ai4g-loading-text');
                if (textEl) textEl.textContent = options.message;
            }

            if (options.subMessage) {
                const msgEl = loadingElement.querySelector('.ai4g-loading-message');
                if (msgEl) msgEl.textContent = options.subMessage;
            }

            // Handle progress bar
            if (options.showProgress) {
                loadingElement.classList.add('with-progress');
                if (typeof options.progress === 'number') {
                    updateProgress(options.progress);
                }
            } else {
                loadingElement.classList.remove('with-progress');
            }

            // Show overlay
            loadingElement.classList.add('active');
            document.body.classList.add('ai4g-loading-active');
        }
    }

    /**
     * Hide loading overlay
     * @param {boolean} force - Force hide immediately
     */
    function hideLoading(force = false) {
        if (!isInitialized || loadingCount === 0) return;

        loadingCount = Math.max(0, loadingCount - 1);

        if (loadingCount === 0 || force) {
            const elapsed = Date.now() - loadingStartTime;
            const remainingTime = Math.max(0, CONFIG.minDisplayTime - elapsed);

            setTimeout(() => {
                if (loadingElement) {
                    loadingElement.classList.remove('active');
                    document.body.classList.remove('ai4g-loading-active');

                    // Reset to defaults after animation
                    setTimeout(() => {
                        const textEl = loadingElement.querySelector('.ai4g-loading-text');
                        const msgEl = loadingElement.querySelector('.ai4g-loading-message');
                        if (textEl) textEl.textContent = CONFIG.defaultMessage;
                        if (msgEl) msgEl.textContent = CONFIG.defaultSubMessage;
                        loadingElement.classList.remove('with-progress');
                        updateProgress(0);
                    }, 400);
                }

                if (force) {
                    loadingCount = 0;
                }
            }, remainingTime);
        }
    }

    /**
     * Update progress bar
     * @param {number} percent - Progress percentage (0-100)
     */
    function updateProgress(percent) {
        if (!loadingElement) return;

        const progressBar = loadingElement.querySelector('.ai4g-loading-progress-bar');
        if (progressBar) {
            progressBar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
        }
    }

    /**
     * Show loading for a specific element/section
     * @param {string|HTMLElement} target - Target element or selector
     * @param {Object} options - Loading options
     */
    function showSectionLoading(target, options = {}) {
        const element = typeof target === 'string' ? document.querySelector(target) : target;
        if (!element) return;

        element.classList.add('section-loading');

        // Create mini loading spinner
        const spinner = document.createElement('div');
        spinner.className = 'ai4g-section-loading-spinner';
        spinner.innerHTML = `
      <div class="ai4g-loading-mascot" style="width: 80px; height: 80px;">
        <div class="ai4g-loading-ring" style="width: 90px; height: 90px;"></div>
        <img src="${CONFIG.mascotUrl}" alt="Loading..." />
      </div>
    `;
        spinner.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 100;
    `;

        element.style.position = element.style.position || 'relative';
        element.appendChild(spinner);
    }

    /**
     * Hide section loading
     * @param {string|HTMLElement} target - Target element or selector
     */
    function hideSectionLoading(target) {
        const element = typeof target === 'string' ? document.querySelector(target) : target;
        if (!element) return;

        element.classList.remove('section-loading');
        const spinner = element.querySelector('.ai4g-section-loading-spinner');
        if (spinner) {
            spinner.remove();
        }
    }

    /**
     * Show button loading state
     * @param {string|HTMLElement} button - Button element or selector
     */
    function showButtonLoading(button) {
        const btn = typeof button === 'string' ? document.querySelector(button) : button;
        if (!btn) return;

        btn.classList.add('btn-loading');
        btn.disabled = true;
        btn.dataset.originalText = btn.textContent;
    }

    /**
     * Hide button loading state
     * @param {string|HTMLElement} button - Button element or selector
     */
    function hideButtonLoading(button) {
        const btn = typeof button === 'string' ? document.querySelector(button) : button;
        if (!btn) return;

        btn.classList.remove('btn-loading');
        btn.disabled = false;
        if (btn.dataset.originalText) {
            btn.textContent = btn.dataset.originalText;
            delete btn.dataset.originalText;
        }
    }

    /**
     * Wrap fetch with automatic loading
     * @param {string} url - Fetch URL
     * @param {Object} options - Fetch options
     * @param {Object} loadingOptions - Loading display options
     */
    async function fetchWithLoading(url, options = {}, loadingOptions = {}) {
        showLoading(loadingOptions);

        try {
            const response = await fetch(url, options);
            return response;
        } finally {
            hideLoading();
        }
    }

    /**
     * Auto-hide loading on page load
     */
    function setupPageLoadHiding() {
        // Show loading immediately
        showLoading({
            message: 'Đang tải trang',
            subMessage: 'Greenie đang chuẩn bị mọi thứ cho bạn...'
        });

        // Hide when page is fully loaded
        if (document.readyState === 'complete') {
            setTimeout(() => hideLoading(), CONFIG.autoHideDelay);
        } else {
            window.addEventListener('load', () => {
                setTimeout(() => hideLoading(), CONFIG.autoHideDelay);
            });
        }
    }

    // Initialize on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLoading);
    } else {
        initLoading();
    }

    // Auto-setup page load hiding if enabled
    if (document.currentScript && document.currentScript.hasAttribute('data-auto-page-load')) {
        setupPageLoadHiding();
    }

    // Expose API
    window.AI4GLoading = {
        show: showLoading,
        hide: hideLoading,
        updateProgress: updateProgress,
        showSection: showSectionLoading,
        hideSection: hideSectionLoading,
        showButton: showButtonLoading,
        hideButton: hideButtonLoading,
        fetchWithLoading: fetchWithLoading,
        init: initLoading
    };

    // Also expose individual functions for convenience
    window.showLoading = showLoading;
    window.hideLoading = hideLoading;

})();
