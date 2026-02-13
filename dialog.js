/* =========================================
   AI 4 Green - Custom Dialog JavaScript Helper
   Replace browser's confirm() with custom dialogs
   ========================================= */

class CustomDialog {
    constructor() {
        this.currentDialog = null;
        this.resolveCallback = null;
    }

    /**
     * Show a custom confirmation dialog
     * @param {Object} options - Dialog configuration
     * @param {string} options.title - Dialog title
     * @param {string} options.message - Dialog message
     * @param {string} options.type - Dialog type: 'success', 'warning', 'danger', 'info'
     * @param {string} options.confirmText - Confirm button text (default: 'OK')
     * @param {string} options.cancelText - Cancel button text (default: 'Hủy')
     * @param {string} options.icon - RemixIcon class (default: auto based on type)
     * @returns {Promise<boolean>} - Resolves to true if confirmed, false if cancelled
     */
    show(options = {}) {
        return new Promise((resolve) => {
            this.resolveCallback = resolve;

            const {
                title = 'ai4g.pages.dev cho biết',
                message = '',
                type = 'info',
                confirmText = 'OK',
                cancelText = 'Hủy',
                icon = this.getDefaultIcon(type)
            } = options;

            // Create dialog HTML
            const dialogHTML = `
                <div class="dialog-overlay" id="customDialog">
                    <div class="dialog-container dialog-${type}">
                        <div class="dialog-header">
                            <div class="dialog-icon">
                                <i class="${icon}"></i>
                            </div>
                            <div class="dialog-header-text">
                                <h3 class="dialog-title">${title}</h3>
                            </div>
                        </div>
                        <div class="dialog-body">
                            <p class="dialog-message">${message}</p>
                        </div>
                        <div class="dialog-footer">
                            <button class="dialog-btn dialog-btn-cancel" id="dialogCancel">
                                ${cancelText}
                            </button>
                            <button class="dialog-btn dialog-btn-confirm" id="dialogConfirm">
                                ${confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            // Insert into DOM
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = dialogHTML;
            this.currentDialog = tempDiv.firstElementChild;
            document.body.appendChild(this.currentDialog);
            document.body.classList.add('dialog-open');

            // Add event listeners
            const confirmBtn = this.currentDialog.querySelector('#dialogConfirm');
            const cancelBtn = this.currentDialog.querySelector('#dialogCancel');
            const overlay = this.currentDialog;

            confirmBtn.addEventListener('click', () => this.close(true));
            cancelBtn.addEventListener('click', () => this.close(false));

            // Close on overlay click (outside dialog)
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    this.close(false);
                }
            });

            // Close on Escape key
            const escapeHandler = (e) => {
                if (e.key === 'Escape') {
                    this.close(false);
                    document.removeEventListener('keydown', escapeHandler);
                }
            };
            document.addEventListener('keydown', escapeHandler);

            // Focus confirm button
            setTimeout(() => confirmBtn.focus(), 100);
        });
    }

    /**
     * Close the dialog with a result
     * @param {boolean} result - true if confirmed, false if cancelled
     */
    close(result) {
        if (!this.currentDialog) return;

        // Add closing animation
        this.currentDialog.classList.add('closing');

        // Wait for animation to complete
        setTimeout(() => {
            if (this.currentDialog && this.currentDialog.parentNode) {
                this.currentDialog.parentNode.removeChild(this.currentDialog);
            }
            this.currentDialog = null;
            document.body.classList.remove('dialog-open');

            // Resolve the promise
            if (this.resolveCallback) {
                this.resolveCallback(result);
                this.resolveCallback = null;
            }
        }, 200);
    }

    /**
     * Get default icon based on dialog type
     * @param {string} type - Dialog type
     * @returns {string} - RemixIcon class
     */
    getDefaultIcon(type) {
        const icons = {
            success: 'ri-checkbox-circle-fill',
            warning: 'ri-error-warning-fill',
            danger: 'ri-close-circle-fill',
            info: 'ri-information-fill'
        };
        return icons[type] || icons.info;
    }

    /**
     * Shorthand for success dialog
     */
    success(title, message, confirmText = 'OK') {
        return this.show({ title, message, type: 'success', confirmText, cancelText: 'Đóng' });
    }

    /**
     * Shorthand for warning dialog
     */
    warning(title, message, confirmText = 'Đồng ý', cancelText = 'Hủy') {
        return this.show({ title, message, type: 'warning', confirmText, cancelText });
    }

    /**
     * Shorthand for danger/error dialog
     */
    danger(title, message, confirmText = 'Xác nhận', cancelText = 'Hủy') {
        return this.show({ title, message, type: 'danger', confirmText, cancelText });
    }

    /**
     * Shorthand for info dialog
     */
    info(title, message, confirmText = 'OK') {
        return this.show({ title, message, type: 'info', confirmText, cancelText: 'Đóng' });
    }

    /**
     * Simple confirm (replaces browser confirm())
     */
    confirm(message, title = 'ai4g.pages.dev cho biết') {
        return this.show({
            title,
            message,
            type: 'info',
            confirmText: 'OK',
            cancelText: 'Hủy'
        });
    }
}

// Create global instance
const dialog = new CustomDialog();

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CustomDialog;
}
