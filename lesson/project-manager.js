/* =========================================
   LESSON PROJECT MANAGER
   Firebase integration for complete project workflow
   ========================================= */

// ========== FIREBASE PROJECT FUNCTIONS ==========

/**
 * Save current project to Firestore
 * @returns {Promise<string>} Project ID
 */
async function saveProjectToFirebase() {
    if (!currentUser) {
        throw new Error('Vui lòng đăng nhập để lưu dự án');
    }

    try {
        const projectData = {
            title: currentProject.title,
            grade: currentProject.grade,
            duration: currentProject.duration,
            subject: currentProject.subject,
            objectives: currentProject.objectives,
            materials: currentProject.materials,
            status: currentProject.status,
            currentStep: currentProject.currentStep,
            lessonPlan: currentProject.lessonPlan,
            worksheet: currentProject.worksheet,
            gradingResults: currentProject.gradingResults,
            teacherNotes: currentProject.teacherNotes,
            authorId: currentUser.uid,
            authorName: currentUser.displayName,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        if (currentProject.id) {
            // Update existing project
            await db.collection('lesson_projects')
                .doc(currentProject.id)
                .update(projectData);

            console.log('Project updated:', currentProject.id);
            return currentProject.id;
        } else {
            // Create new project
            projectData.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            projectData.lastOpenedAt = firebase.firestore.FieldValue.serverTimestamp();

            const docRef = await db.collection('lesson_projects').add(projectData);
            currentProject.id = docRef.id;
            currentProject.createdAt = Date.now();

            console.log('Project created:', docRef.id);
            return docRef.id;
        }
    } catch (error) {
        console.error('Error saving project:', error);
        throw error;
    }
}

/**
 * Load project from Firestore
 * @param {string} projectId - Project ID to load
 */
async function loadProjectFromFirebase(projectId) {
    try {
        const doc = await db.collection('lesson_projects').doc(projectId).get();

        if (!doc.exists) {
            throw new Error('Dự án không tồn tại');
        }

        const data = doc.data();

        // Update currentProject
        currentProject = {
            id: doc.id,
            title: data.title || '',
            grade: data.grade || 'THCS',
            duration: data.duration || 45,
            subject: data.subject || '',
            objectives: data.objectives || '',
            materials: data.materials || '',
            status: data.status || 'draft',
            currentStep: data.currentStep || 1,
            lessonPlan: data.lessonPlan || null,
            worksheet: data.worksheet || null,
            gradingResults: data.gradingResults || [],
            teacherNotes: data.teacherNotes || '',
            authorId: data.authorId,
            authorName: data.authorName,
            createdAt: data.createdAt?.toMillis() || null,
            updatedAt: data.updatedAt?.toMillis() || null,
            lastOpenedAt: data.lastOpenedAt?.toMillis() || null
        };

        // Update last opened timestamp
        await db.collection('lesson_projects').doc(projectId).update({
            lastOpenedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        // Restore UI state
        restoreProjectState();

        showToast('Đã tải dự án: ' + currentProject.title);
        console.log('Project loaded:', projectId);
    } catch (error) {
        console.error('Error loading project:', error);
        showToast('Lỗi: ' + error.message, 'error');
    }
}

/**
 * Restore UI state from currentProject
 */
function restoreProjectState() {
    // Restore Step 1 inputs
    if ($('projectName')) $('projectName').value = currentProject.title;
    $('grade').value = currentProject.grade;
    $('duration').value = currentProject.duration;
    $('subject').value = currentProject.subject;
    $('objectives').value = currentProject.objectives;

    // Restore Step 2 inputs
    $('materials').value = currentProject.materials;

    // Restore lesson plan
    if (currentProject.lessonPlan && currentProject.lessonPlan.html) {
        if ($('lessonContent')) {
            $('lessonContent').innerHTML = currentProject.lessonPlan.html;
        }
        if ($('lessonPreview')) {
            $('lessonPreview').style.display = 'block';
        }
        if ($('completionActions')) {
            $('completionActions').style.display = 'block';
        }
        if ($('saveLessonBtn')) {
            $('saveLessonBtn').style.display = 'inline-flex';
        }
    }

    // Restore worksheet
    if (currentProject.worksheet && currentProject.worksheet.html) {
        if ($('worksheetContent')) {
            $('worksheetContent').innerHTML = currentProject.worksheet.html;
        }
        if ($('worksheetPreview')) {
            $('worksheetPreview').style.display = 'block';
        }
        if ($('wsType')) {
            $('wsType').value = currentProject.worksheet.type || 'individual';
        }
        if ($('wsFocus')) {
            $('wsFocus').value = currentProject.worksheet.focus || '';
        }
    }

    // Restore grading results
    if (currentProject.gradingResults && currentProject.gradingResults.length > 0) {
        displayAllGradingResults();
        if ($('gradingResult')) {
            $('gradingResult').style.display = 'block';
        }
    }

    // Jump to current step
    currentStep = currentProject.currentStep;
    updateStepUI();

    // Update project status badge
    updateProjectStatusBadge();
}

/**
 * Delete project from Firestore
 * @param {string} projectId - Project ID to delete
 */
async function deleteProjectFromFirebase(projectId) {
    if (!confirm('Bạn có chắc muốn xóa dự án này? Hành động này không thể hoàn tác.')) {
        return;
    }

    try {
        await db.collection('lesson_projects').doc(projectId).delete();
        showToast('Đã xóa dự án');

        // Reload library
        loadProjectLibrary();

        // If deleting current project, reset
        if (currentProject.id === projectId) {
            resetWorkflow();
        }
    } catch (error) {
        console.error('Error deleting project:', error);
        showToast('Lỗi: ' + error.message, 'error');
    }
}

/**
 * Load all projects from Firestore
 */
async function loadProjectLibrary() {
    if (!currentUser) {
        console.log('No user logged in');
        return;
    }

    try {
        // Remove orderBy to avoid index requirement
        const snapshot = await db.collection('lesson_projects')
            .where('authorId', '==', currentUser.uid)
            .get();

        const projects = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            createdAt: doc.data().createdAt?.toMillis(),
            updatedAt: doc.data().updatedAt?.toMillis()
        }));

        // Sort in JavaScript instead of Firestore
        projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

        displayProjectLibrary(projects);
    } catch (error) {
        console.error('Error loading projects:', error);

        // Show user-friendly error message
        const container = $('historyList');
        if (container) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="ri-error-warning-line" style="font-size: 3rem; color: #e74c3c;"></i>
                    <p>Lỗi tải lịch sử: ${error.message}</p>
                    <button onclick="loadProjectLibrary()" class="btn btn-primary" style="margin-top: 10px;">
                        <i class="ri-refresh-line"></i> Thử lại
                    </button>
                </div>
            `;
        }
    }
}

/**
 * Display projects in library modal
 * @param {Array} projects - Array of project objects
 */
function displayProjectLibrary(projects) {
    const container = $('historyList');
    if (!container) return;

    if (projects.length === 0) {
        container.innerHTML = `
            <p class="empty-state">
                <i class="ri-inbox-line"></i>
                Chưa có dự án nào được lưu
            </p>
        `;
        return;
    }

    container.innerHTML = projects.map(project => `
        <div class="project-card" onclick="openProject('${project.id}')">
            <div class="project-header">
                <h4>${escapeHtml(project.title)}</h4>
                <span class="project-status status-${project.status}">
                    ${getStatusLabel(project.status)}
                </span>
            </div>
            <div class="project-meta">
                <span><i class="ri-book-line"></i> ${escapeHtml(project.subject)}</span>
                <span><i class="ri-time-line"></i> ${project.duration} phút</span>
                <span><i class="ri-graduation-cap-line"></i> ${project.grade}</span>
            </div>
            <div class="project-progress">
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${getProgressPercent(project.status)}%"></div>
                </div>
                <span class="progress-text">${getProgressText(project.status)}</span>
            </div>
            <div class="project-actions">
                <button onclick="event.stopPropagation(); openProject('${project.id}')" class="btn-sm btn-primary">
                    <i class="ri-play-line"></i> Tiếp tục
                </button>
                <button onclick="event.stopPropagation(); deleteProjectFromFirebase('${project.id}')" class="btn-sm btn-danger">
                    <i class="ri-delete-bin-line"></i>
                </button>
            </div>
            <div class="project-footer">
                <small>Cập nhật: ${formatProjectDate(project.updatedAt)}</small>
            </div>
        </div>
    `).join('');
}

/**
 * Open project and close library modal
 * @param {string} projectId - Project ID to open
 */
async function openProject(projectId) {
    // Close library modal
    if ($('libraryModal')) {
        $('libraryModal').classList.remove('active');
    }

    // Load project
    await loadProjectFromFirebase(projectId);
}

// ========== HELPER FUNCTIONS ==========

function getStatusLabel(status) {
    const labels = {
        'draft': 'Nháp',
        'lesson_created': 'Đã có giáo án',
        'worksheet_created': 'Đã có phiếu BT',
        'graded': 'Đã chấm bài',
        'completed': 'Hoàn thành'
    };
    return labels[status] || 'Nháp';
}

function getProgressPercent(status) {
    const percents = {
        'draft': 20,
        'lesson_created': 40,
        'worksheet_created': 60,
        'graded': 80,
        'completed': 100
    };
    return percents[status] || 0;
}

function getProgressText(status) {
    const texts = {
        'draft': 'Đang soạn',
        'lesson_created': 'Đã có giáo án',
        'worksheet_created': 'Đã có phiếu BT',
        'graded': 'Đã chấm bài',
        'completed': 'Hoàn thành'
    };
    return texts[status] || 'Đang soạn';
}

function formatProjectDate(timestamp) {
    if (!timestamp) return 'Chưa rõ';

    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;

    // Less than 1 hour
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} phút trước`;
    }

    // Less than 1 day
    if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours} giờ trước`;
    }

    // Less than 7 days
    if (diff < 604800000) {
        const days = Math.floor(diff / 86400000);
        return `${days} ngày trước`;
    }

    // Format as date
    return date.toLocaleDateString('vi-VN');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function updateProjectStatusBadge() {
    const badge = $('projectStatusBadge');
    if (!badge) return;

    const statusText = currentProject.id ?
        `<i class="ri-save-line"></i> ${getStatusLabel(currentProject.status)}` :
        '<i class="ri-file-add-line"></i> Chưa lưu';

    badge.innerHTML = statusText;
    badge.className = `project-status-badge status-${currentProject.status}`;
}

// ========== ENHANCED GRADING FUNCTIONS ==========

/**
 * Display all grading results
 */
function displayAllGradingResults() {
    const container = $('gradingContent');
    if (!container) return;

    const results = currentProject.gradingResults;

    if (results.length === 0) {
        container.innerHTML = '<p class="empty-state">Chưa có kết quả chấm bài nào</p>';
        return;
    }

    // Calculate average
    const average = results.reduce((sum, r) => sum + (r.score || 0), 0) / results.length;

    container.innerHTML = `
        <div class="grading-summary">
            <h4><i class="ri-file-list-3-line"></i> Đã chấm: ${results.length} bài</h4>
            <p class="average-score">Điểm trung bình: <strong>${average.toFixed(1)}/10</strong></p>
        </div>
        
        <div class="grading-list">
            ${results.map((result, index) => `
                <div class="grading-item">
                    <div class="grading-header">
                        <h5><i class="ri-user-line"></i> ${escapeHtml(result.studentName || `Học sinh ${index + 1}`)}</h5>
                        <span class="score-badge">${result.score}/10</span>
                    </div>
                    ${result.imageUrl ? `
                        <div class="grading-image">
                            <img src="${result.imageUrl}" alt="Bài làm" style="max-width: 200px; border-radius: 8px;">
                        </div>
                    ` : ''}
                    <div class="grading-body">
                        <div class="feedback-section">
                            <h6><i class="ri-chat-3-line"></i> Nhận xét:</h6>
                            <p>${escapeHtml(result.feedback || 'Không có nhận xét')}</p>
                        </div>
                        ${result.strengths && result.strengths.length > 0 ? `
                            <div class="strengths-section">
                                <h6><i class="ri-thumb-up-line"></i> Điểm mạnh:</h6>
                                <ul>
                                    ${result.strengths.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
                                </ul>
                            </div>
                        ` : ''}
                        ${result.improvements && result.improvements.length > 0 ? `
                            <div class="improvements-section">
                                <h6><i class="ri-lightbulb-line"></i> Cần cải thiện:</h6>
                                <ul>
                                    ${result.improvements.map(i => `<li>${escapeHtml(i)}</li>`).join('')}
                                </ul>
                            </div>
                        ` : ''}
                    </div>
                    <div class="grading-footer">
                        <small><i class="ri-time-line"></i> ${formatProjectDate(result.gradedAt)}</small>
                        <button onclick="deleteGradingResult(${index})" class="btn-sm btn-danger">
                            <i class="ri-delete-bin-line"></i> Xóa
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>
        
        <button class="btn btn-primary" onclick="addAnotherStudent()" style="margin-top: 20px;">
            <i class="ri-add-line"></i> Chấm thêm bài khác
        </button>
    `;
}

/**
 * Delete a grading result
 * @param {number} index - Index of result to delete
 */
async function deleteGradingResult(index) {
    if (!confirm('Bạn có chắc muốn xóa kết quả chấm này?')) {
        return;
    }

    currentProject.gradingResults.splice(index, 1);

    // Update status if no more results
    if (currentProject.gradingResults.length === 0) {
        currentProject.status = 'worksheet_created';
    }

    // Save and refresh display
    await saveProjectToFirebase();
    displayAllGradingResults();
    showToast('Đã xóa kết quả chấm');
}

/**
 * Reset grading form to add another student
 */
function addAnotherStudent() {
    // Clear student name input
    if ($('studentName')) {
        $('studentName').value = '';
    }

    // Clear image preview
    if ($('studentWorkPreview')) {
        $('studentWorkPreview').style.display = 'none';
        $('studentWorkPreview').src = '';
    }

    // Reset upload zone
    if ($('uploadGradingZone')) {
        $('uploadGradingZone').style.display = 'flex';
    }

    // Disable grade button
    if ($('gradeBtn')) {
        $('gradeBtn').disabled = true;
    }

    // Clear file input
    if ($('assessmentInput')) {
        $('assessmentInput').value = '';
    }

    showToast('Sẵn sàng chấm bài tiếp theo');
}

console.log('Project Manager loaded');
