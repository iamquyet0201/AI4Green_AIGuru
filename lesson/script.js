/* =========================================
   AI4GREEN LESSON PLANNER - JAVASCRIPT
   3-Step Flow with Optional Features
   ========================================= */

// ========== FIREBASE CONFIGURATION ==========
const firebaseConfig = {
    apiKey: "AIzaSyChybYZOq1UPBexD0JCCWLCqN6Gt2iOabQ",
    authDomain: "ai4green-final.firebaseapp.com",
    projectId: "ai4green-final",
    storageBucket: "ai4green-final.firebasestorage.app",
    messagingSenderId: "408859376522",
    appId: "1:408859376522:web:6c354652d0178cd99ae673",
    measurementId: "G-6YDH51335W"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;

// ========== API CONFIGURATION ==========
const GEMINI_API_KEY = "AIzaSyAuWqWLWMpY96VQCN4dbb-fJZ29NI5mt9o";
const GEMINI_MODEL = "gemini-3-flash-preview";
const DETECT_API_URL = "https://cd475c4581a3.ngrok-free.app/predict";

// ========== STATE MANAGEMENT ==========
let currentStep = 1;

// Complete Project Object (replaces simple lessonData)
let currentProject = {
    // Firebase ID
    id: null,

    // Basic Info
    title: '',
    grade: 'THCS',
    duration: 45,
    subject: '',
    objectives: '',
    materials: '',

    // Workflow Status
    status: 'draft', // draft | lesson_created | worksheet_created | graded | completed
    currentStep: 1,

    // Generated Content
    lessonPlan: null, // { html, createdAt, editedAt }
    worksheet: null,  // { type, html, focus, createdAt }

    // Grading Results (multiple students)
    gradingResults: [], // [{ studentName, imageUrl, score, feedback, strengths, improvements, gradedAt }]

    // Teacher Notes
    teacherNotes: '',

    // Metadata
    authorId: null,
    authorName: null,
    createdAt: null,
    updatedAt: null,
    lastOpenedAt: null
};

// ========== DOM ELEMENTS ==========
const $ = (id) => document.getElementById(id);

// ========== AUTHENTICATION ==========
auth.onAuthStateChanged((user) => {
    if (user) {
        currentUser = user;
        console.log("User authenticated:", user.email);

        if ($('userInfo')) {
            $('userInfo').style.display = 'flex';
            $('userAvatar').src = user.photoURL;
            $('userName').innerText = user.displayName;
        }

        loadHistory();
    } else {
        currentUser = null;
        sessionStorage.setItem('redirectAfterLogin', window.location.href);
        window.location.href = "../login.html";
    }
});

// Prevent back button bypass - check auth when page becomes visible
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !currentUser) {
        console.log("Page visible but no user - redirecting to login");
        sessionStorage.setItem('redirectAfterLogin', window.location.href);
        window.location.href = "../login.html";
    }
});

if ($('logoutBtn')) {
    $('logoutBtn').addEventListener('click', () => {
        auth.signOut().then(() => {
            showToast('Đã đăng xuất');
        });
    });
}

// ========== STEP NAVIGATION (3 STEPS ONLY) ==========
function nextStep(step) {
    if (!validateStep(currentStep)) {
        return;
    }

    saveStepData(currentStep);
    currentStep = step;
    updateStepUI();
}

function prevStep(step) {
    currentStep = step;
    updateStepUI();
}

function updateStepUI() {
    document.querySelectorAll('.step-content').forEach(el => {
        el.classList.remove('active');
    });

    $(`step-${currentStep}`).classList.add('active');

    document.querySelectorAll('.step-item').forEach((el, index) => {
        el.classList.remove('active');
        if (index + 1 < currentStep) {
            el.classList.add('completed');
        } else {
            el.classList.remove('completed');
        }
    });

    document.querySelector(`.step-item[data-step="${currentStep}"]`).classList.add('active');

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function validateStep(step) {
    switch (step) {
        case 1:
            if (!$('subject').value.trim()) {
                showToast('Vui lòng nhập môn học', 'error');
                $('subject').focus();
                return false;
            }
            return true;
        case 2:
            if (!$('materials').value.trim()) {
                showToast('Vui lòng nhập vật liệu hoặc tải ảnh lên', 'error');
                return false;
            }
            return true;
        default:
            return true;
    }
}

function saveStepData(step) {
    switch (step) {
        case 1:
            currentProject.title = $('projectName')?.value || `${$('subject').value} - ${$('grade').value}`;
            currentProject.grade = $('grade').value;
            currentProject.duration = $('duration').value;
            currentProject.subject = $('subject').value;
            currentProject.objectives = $('objectives').value;
            break;
        case 2:
            currentProject.materials = $('materials').value;
            break;
    }
}

function resetWorkflow() {
    currentStep = 1;

    // Reset currentProject
    currentProject = {
        id: null,
        title: '',
        grade: 'THCS',
        duration: 45,
        subject: '',
        objectives: '',
        materials: '',
        status: 'draft',
        currentStep: 1,
        lessonPlan: null,
        worksheet: null,
        gradingResults: [],
        teacherNotes: '',
        authorId: null,
        authorName: null,
        createdAt: null,
        updatedAt: null,
        lastOpenedAt: null
    };

    // Reset form inputs
    if ($('projectName')) $('projectName').value = '';
    $('grade').value = 'THCS';
    $('duration').value = 45;
    $('subject').value = '';
    $('objectives').value = '';
    $('materials').value = '';

    // Hide previews
    if ($('lessonPreview')) $('lessonPreview').style.display = 'none';
    if ($('completionActions')) $('completionActions').style.display = 'none';
    if ($('worksheetPreview')) $('worksheetPreview').style.display = 'none';
    if ($('gradingResult')) $('gradingResult').style.display = 'none';

    updateStepUI();
    if (typeof updateProjectStatusBadge === 'function') {
        updateProjectStatusBadge();
    }
    showToast('Đã reset workflow, bắt đầu bài mới!');
}

// ========== HELPER FUNCTIONS ==========
function cleanJsonString(text) {
    if (!text) return "{}";

    let clean = text.trim();

    // Remove markdown code blocks
    clean = clean.replace(/^```json\s*/i, '');
    clean = clean.replace(/^```\s*/i, '');
    clean = clean.replace(/\s*```$/i, '');
    clean = clean.trim();

    // Extract JSON object
    const firstBrace = clean.indexOf('{');
    const lastBrace = clean.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        clean = clean.substring(firstBrace, lastBrace + 1);
    }

    // IMPROVED: Smart newline escaping with better escape sequence tracking
    let result = '';
    let inString = false;
    let escapeNext = false;

    for (let i = 0; i < clean.length; i++) {
        const char = clean[i];

        if (escapeNext) {
            // If previous char was backslash, keep current char as-is
            result += char;
            escapeNext = false;
            continue;
        }

        if (char === '\\') {
            // Mark that next char is escaped
            result += char;
            escapeNext = true;
            continue;
        }

        if (char === '"') {
            // Toggle string state
            inString = !inString;
            result += char;
            continue;
        }

        // Only escape special chars when inside strings
        if (inString) {
            if (char === '\n') {
                result += '\\n';
            } else if (char === '\r') {
                result += '\\r';
            } else if (char === '\t') {
                result += '\\t';
            } else {
                result += char;
            }
        } else {
            result += char;
        }
    }

    clean = result;

    // Remove trailing commas
    let prev = '';
    while (prev !== clean) {
        prev = clean;
        clean = clean.replace(/,(\s*[}\]])/g, '$1');
    }

    // Remove control characters
    clean = clean.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    return clean;
}

async function callGemini(prompt, isJson = true) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
    const body = {
        contents: [{ parts: [{ text: prompt }] }]
    };

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });

    if (!res.ok) throw new Error("Gemini API Error: " + res.status);
    const data = await res.json();
    const text = data.candidates[0].content.parts[0].text;

    if (!isJson) {
        return text;
    }

    // Try multiple strategies to parse JSON
    console.log('Raw API response:', text.substring(0, 500));

    // Strategy 1: Try parsing directly (if API returned valid JSON)
    try {
        const parsed = JSON.parse(text);
        console.log('✓ Direct parse successful');
        return parsed;
    } catch (e) {
        console.log('✗ Direct parse failed:', e.message);
    }

    // Strategy 2: Clean and parse
    try {
        const cleaned = cleanJsonString(text);
        console.log('Cleaned JSON:', cleaned.substring(0, 500));
        const parsed = JSON.parse(cleaned);
        console.log('✓ Cleaned parse successful');
        return parsed;
    } catch (e) {
        console.log('✗ Cleaned parse failed:', e.message);
    }

    // Strategy 3: Extract JSON using regex
    try {
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const extracted = jsonMatch[0];
            console.log('Extracted JSON:', extracted.substring(0, 500));
            const cleaned = cleanJsonString(extracted);
            const parsed = JSON.parse(cleaned);
            console.log('✓ Regex extraction successful');
            return parsed;
        }
    } catch (e) {
        console.log('✗ Regex extraction failed:', e.message);
    }

    // Strategy 4: Try repair
    try {
        const repaired = repairJson(text);
        console.log('Repaired JSON:', repaired.substring(0, 500));
        const parsed = JSON.parse(repaired);
        console.log('✓ Repair successful');
        return parsed;
    } catch (e) {
        console.log('✗ Repair failed:', e.message);
    }

    // Strategy 5: Last resort - try to extract just title and htmlContent manually
    try {
        console.log('Attempting manual extraction...');
        const titleMatch = text.match(/"title"\s*:\s*"([^"]+)"/);
        const htmlMatch = text.match(/"htmlContent"\s*:\s*"([\s\S]+?)"\s*}/);

        if (titleMatch && htmlMatch) {
            const result = {
                title: titleMatch[1],
                htmlContent: htmlMatch[1].replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t')
            };
            console.log('✓ Manual extraction successful');
            return result;
        }
    } catch (e) {
        console.log('✗ Manual extraction failed:', e.message);
    }

    // All strategies failed
    console.error('All parsing strategies failed. Raw text:', text);
    throw new Error('Không thể phân tích phản hồi từ AI. Vui lòng thử lại.');
}

// Advanced JSON repair function
function repairJson(text) {
    let repaired = text.trim();

    // Remove markdown code blocks
    repaired = repaired.replace(/```json\s*/gi, '').replace(/```\s*/g, '');

    // Extract JSON object
    const firstBrace = repaired.indexOf('{');
    const lastBrace = repaired.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        repaired = repaired.substring(firstBrace, lastBrace + 1);
    }

    // Fix trailing commas (multiple passes)
    let prev = '';
    while (prev !== repaired) {
        prev = repaired;
        repaired = repaired.replace(/,(\s*[}\]])/g, '$1');
    }

    // Fix missing commas between properties
    repaired = repaired.replace(/"\s*\n\s*"/g, '",\n"');

    // Remove control characters except newlines and tabs
    repaired = repaired.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // Fix unescaped newlines in strings
    repaired = repaired.replace(/([^\\])\n/g, '$1\\n');

    return repaired;
}

async function callGeminiVision(prompt, base64Image) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
    const body = {
        contents: [{
            parts: [
                { text: prompt },
                { inline_data: { mime_type: "image/jpeg", data: base64Image } }
            ]
        }]
    };

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        const errorText = await res.text();
        console.error('Gemini Vision API Error:', res.status, errorText);
        throw new Error(`Gemini Vision API Error: ${res.status}`);
    }

    const data = await res.json();

    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
        console.error('Invalid response from Gemini Vision:', data);
        throw new Error('Phản hồi không hợp lệ từ AI');
    }

    return data.candidates[0].content.parts[0].text;
}

function showToast(message, type = 'success') {
    const toast = $('toast');
    const toastMessage = $('toastMessage');

    toastMessage.textContent = message;
    toast.className = 'toast show';

    if (type === 'error') {
        toast.style.background = '#ef4444';
    } else {
        toast.style.background = '#0f172a';
    }

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function setLoading(elementId, isLoading, loadingText = 'Đang xử lý...') {
    const el = $(elementId);
    if (!el) return;

    if (isLoading) {
        el.disabled = true;
        el.dataset.originalText = el.innerHTML;
        el.innerHTML = `<i class="ri-loader-4-line" style="animation: spin 1s linear infinite;"></i> ${loadingText}`;
    } else {
        el.disabled = false;
        if (el.dataset.originalText) {
            el.innerHTML = el.dataset.originalText;
        }
    }
}

const style = document.createElement('style');
style.textContent = `
    @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }
`;
document.head.appendChild(style);

// ========== YOLO DETECTION ==========
if ($('yoloBtn')) {
    $('yoloBtn').addEventListener('click', () => {
        $('hiddenYoloInput').click();
    });
}

if ($('hiddenYoloInput')) {
    $('hiddenYoloInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const status = $('statusStep2');
        setLoading('yoloBtn', true, 'Đang nhận diện...');
        status.textContent = 'AI đang phân tích ảnh...';

        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await fetch(DETECT_API_URL, { method: "POST", body: formData });

            if (!res.ok) throw new Error("Lỗi Server YOLO");

            const data = await res.json();
            let text = "";
            const counts = data.label_counts || data.stats || {};
            for (let [k, v] of Object.entries(counts)) {
                text += `${v} ${k}, `;
            }
            $('materials').value = text.slice(0, -2);

            status.textContent = '✓ Đã nhận diện thành công!';
            showToast('Nhận diện vật liệu thành công!');
        } catch (err) {
            console.warn(err);
            status.textContent = 'Không kết nối được Server AI. Vui lòng nhập tay.';
            $('materials').value = "Chai nhựa, Bìa carton, Vỏ lon";
            showToast('Không kết nối được AI, vui lòng nhập tay', 'error');
        } finally {
            setLoading('yoloBtn', false);
        }
    });
}

// ========== LESSON GENERATION ==========
if ($('generateLessonBtn')) {
    $('generateLessonBtn').addEventListener('click', async () => {
        const status = $('statusStep3');
        setLoading('generateLessonBtn', true, 'AI đang soạn bài...');
        status.textContent = 'Đang kết nối tới Gemini AI...';

        const prompt = `
            Đóng vai giáo viên giỏi. Soạn giáo án chi tiết môn ${currentProject.subject} cho lớp ${currentProject.grade}.
            Thời lượng: ${currentProject.duration} phút.
            Chủ đề/Vật liệu sử dụng: ${currentProject.materials}.
            Mục tiêu bài học: ${currentProject.objectives}.
            
            QUAN TRỌNG: Trả về JSON hợp lệ với cấu trúc sau:
            {
                "title": "Tên bài học (Ngắn gọn, hấp dẫn)",
                "htmlContent": "Nội dung HTML của giáo án"
            }
            
            Lưu ý khi tạo htmlContent:
            - Sử dụng thẻ <h3> cho đề mục (I. Mục tiêu, II. Chuẩn bị, III. Tiến trình)
            - Sử dụng <ul>, <p>, <table> nếu cần
            - KHÔNG dùng Markdown
            - KHÔNG dùng thẻ <html> hay <body>
            - Trình bày chuẩn giáo án công văn ${currentProject.grade === 'TieuHoc' ? '2345' : '5512'}
            - Giới hạn độ dài phù hợp với ${currentProject.duration} phút
            - Trong HTML, sử dụng dấu nháy đơn (') thay vì dấu nháy kép (") cho các thuộc tính
            
            Chỉ trả về JSON object, không thêm text hay giải thích nào khác.
        `;

        try {
            const data = await callGemini(prompt, true);

            currentProject.title = data.title;
            currentProject.lessonPlan = {
                html: data.htmlContent,
                createdAt: Date.now()
            };
            currentProject.status = 'lesson_created';
            currentProject.currentStep = 3;

            $('lessonTitle').textContent = data.title;
            $('lessonContent').innerHTML = data.htmlContent;
            $('lessonPreview').style.display = 'block';
            $('completionActions').style.display = 'block';

            if (currentUser && $('saveLessonBtn')) {
                $('saveLessonBtn').style.display = 'flex';
            }

            status.textContent = '✓ Đã soạn xong giáo án!';
            showToast('Tạo giáo án thành công!');

            // AUTO-SAVE to Firebase
            if (currentUser) {
                try {
                    await saveToFirebase('lesson');
                    console.log('✓ Auto-saved to library');
                } catch (saveError) {
                    console.error('Auto-save failed:', saveError);
                    // Don't show error to user, just log it
                }
            }
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi tạo giáo án: ' + e.message, 'error');
        } finally {
            setLoading('generateLessonBtn', false);
        }
    });
}

// ========== EDIT LESSON ==========
if ($('editLessonBtn')) {
    $('editLessonBtn').addEventListener('click', () => {
        const content = $('lessonContent');
        const isEditing = content.getAttribute('contenteditable') === 'true';

        if (isEditing) {
            content.setAttribute('contenteditable', 'false');
            $('editLessonBtn').innerHTML = '<i class="ri-edit-line"></i>';
            currentProject.lessonPlan.html = content.innerHTML;
            showToast('Đã lưu chỉnh sửa');
        } else {
            content.setAttribute('contenteditable', 'true');
            $('editLessonBtn').innerHTML = '<i class="ri-save-line"></i>';
            content.focus();
            showToast('Chế độ chỉnh sửa');
        }
    });
}

// ========== NAVIGATION TO OPTIONAL FEATURES ==========
function goToWorksheet() {
    console.log('goToWorksheet called');
    currentStep = 4;
    document.querySelectorAll('.step-content').forEach(el => el.classList.remove('active'));
    const step4 = $('step-4');
    console.log('step-4 element:', step4);
    if (step4) {
        step4.classList.add('active');
    } else {
        console.error('step-4 not found!');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goToGrading() {
    console.log('goToGrading called');
    currentStep = 5;
    document.querySelectorAll('.step-content').forEach(el => el.classList.remove('active'));
    const step5 = $('step-5');
    console.log('step-5 element:', step5);
    if (step5) {
        step5.classList.add('active');
    } else {
        console.error('step-5 not found!');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function backToLesson() {
    console.log('backToLesson called');
    currentStep = 3;
    document.querySelectorAll('.step-content').forEach(el => el.classList.remove('active'));
    const step3 = $('step-3');
    if (step3) {
        step3.classList.add('active');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeLibraryModal() {
    $('libraryModal').classList.remove('active');
}

// Library Modal (Keep this one)
if ($('openLibraryBtn')) {
    $('openLibraryBtn').addEventListener('click', () => {
        $('libraryModal').classList.add('active');
    });
}
if ($('closeLibraryBtn')) {
    $('closeLibraryBtn').addEventListener('click', () => {
        $('libraryModal').classList.remove('active');
    });
}

// Close library modal on outside click
if ($('libraryModal')) {
    $('libraryModal').addEventListener('click', (e) => {
        if (e.target === $('libraryModal')) {
            $('libraryModal').classList.remove('active');
        }
    });
}

// ========== WORKSHEET GENERATION ==========
if ($('generateWorksheetBtn')) {
    $('generateWorksheetBtn').addEventListener('click', async () => {
        const status = $('statusWorksheet');
        const wsType = $('wsType').value;
        const wsFocus = $('wsFocus').value;

        setLoading('generateWorksheetBtn', true, 'Đang tạo phiếu...');
        status.textContent = `Đang tạo phiếu ${wsType === 'group' ? 'nhóm' : 'cá nhân'}...`;

        let specificPrompt = "";
        if (wsType === 'group') {
            specificPrompt = `
                Tạo một PHIẾU HỌC TẬP NHÓM (Group Worksheet).
                Mục tiêu: Thực hành, quan sát, điền số liệu.
                Yêu cầu định dạng HTML:
                - Tạo một bảng (table) có border="1" style="border-collapse:collapse; width:100%; max-width:600px;" để học sinh điền kết quả thực hành.
                - Các cột gợi ý: Bước thực hiện, Hiện tượng quan sát, Kết quả/Giải thích.
                - Thêm phần "Phân công nhiệm vụ" ở đầu.
            `;
        } else {
            specificPrompt = `
                Tạo một PHIẾU BÀI TẬP CÁ NHÂN.
                Mục tiêu: Đánh giá nhanh kiến thức.
                Yêu cầu định dạng HTML:
                - Gồm 3 câu hỏi trắc nghiệm (A, B, C, D).
                - 1 Câu hỏi tự luận ngắn.
            `;
        }

        // Context-aware: Use lesson data if available, otherwise standalone
        const lessonContext = currentProject.title ?
            `Dựa trên nội dung bài học: "${currentProject.title}" (Môn: ${currentProject.subject}, Lớp: ${currentProject.grade}).` :
            `Tạo phiếu bài tập cho môn ${currentProject.subject || 'học'} lớp ${currentProject.grade}.`;

        const fullPrompt = `
            ${lessonContext}
            ${specificPrompt}
            Yêu cầu đặc biệt của giáo viên: "${wsFocus}".
            
            LƯU Ý VỀ CÔNG THỨC TOÁN:
            - Nếu có công thức toán, sử dụng ký hiệu LaTeX trong thẻ \\(...\\) cho inline hoặc \\[...\\] cho display
            - Ví dụ: \\(x^2 + y^2 = z^2\\) hoặc \\[E = mc^2\\]
            
            QUAN TRỌNG: Trả về theo format SAU ĐÂY (KHÔNG dùng JSON):
            
            ===STUDENT_VERSION===
            [HTML phiếu bài tập cho học sinh - KHÔNG có đáp án]
            ===END_STUDENT===
            
            ===TEACHER_VERSION===
            [HTML đáp án gợi ý cho giáo viên - có lời giải chi tiết]
            ===END_TEACHER===
            
            Lưu ý:
            - Dùng font-family: 'Baloo 2', Arial, sans-serif
            - Bảng có style='border-collapse:collapse; width:100%; max-width:700px; margin:20px auto;'
            - KHÔNG thêm text nào khác ngoài 2 phần trên
        `;

        try {
            const response = await callGemini(fullPrompt, false); // false = text mode, not JSON

            // Parse using delimiters
            const studentMatch = response.match(/===STUDENT_VERSION===([\s\S]*?)===END_STUDENT===/);
            const teacherMatch = response.match(/===TEACHER_VERSION===([\s\S]*?)===END_TEACHER===/);

            if (!studentMatch || !teacherMatch) {
                throw new Error('Không tìm thấy delimiter trong response');
            }

            currentProject.worksheet = {
                html: response, // Store the full response for now, or adjust if only student/teacher is needed
                student: studentMatch[1].trim(),
                teacher: teacherMatch[1].trim(),
                type: $('wsType').value,
                focus: $('wsFocus').value,
                createdAt: Date.now()
            };
            currentProject.currentWorksheetView = 'student';

            // Display student version by default
            $('worksheetContent').innerHTML = `
                <div style="font-family: 'Baloo 2', Arial, sans-serif;">
                    <div style="margin-bottom: 20px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                        <button id="viewStudentBtn" class="btn btn-primary" style="font-family: 'Baloo 2', Arial, sans-serif;">Phiếu Học Sinh</button>
                        <button id="viewTeacherBtn" class="btn btn-outline" style="font-family: 'Baloo 2', Arial, sans-serif;">Đáp Án GV</button>
                        <button id="downloadDocxBtn" class="btn btn-success" style="font-family: 'Baloo 2', Arial, sans-serif;"><i class="ri-file-word-line"></i> Tải DOCX</button>
                        <button id="saveWorksheetBtn" class="btn btn-success" style="font-family: 'Baloo 2', Arial, sans-serif;"><i class="ri-save-line"></i> Lưu Phiếu BT</button>
                    </div>
                    <div id="worksheetDisplay" style="font-family: 'Baloo 2', Arial, sans-serif;">${currentProject.worksheet.student}</div>
                </div>
            `;

            // Trigger MathJax rendering
            if (typeof MathJax !== 'undefined') {
                MathJax.typesetPromise().catch((err) => console.log('MathJax error:', err));
            }

            // Add event listeners for toggle buttons
            if ($('viewStudentBtn')) {
                $('viewStudentBtn').addEventListener('click', () => {
                    $('worksheetDisplay').innerHTML = currentProject.worksheet.student;
                    $('viewStudentBtn').classList.add('active');
                    $('viewTeacherBtn').classList.remove('active');
                    currentProject.currentWorksheetView = 'student';
                    if (typeof MathJax !== 'undefined') {
                        MathJax.typesetPromise();
                    }
                });
            }

            if ($('viewTeacherBtn')) {
                $('viewTeacherBtn').addEventListener('click', () => {
                    $('worksheetDisplay').innerHTML = currentProject.worksheet.teacher;
                    $('viewTeacherBtn').classList.add('active');
                    $('viewStudentBtn').classList.remove('active');
                    currentProject.currentWorksheetView = 'teacher';
                    if (typeof MathJax !== 'undefined') {
                        MathJax.typesetPromise();
                    }
                });
            }

            // Download DOCX button
            if ($('downloadDocxBtn')) {
                $('downloadDocxBtn').addEventListener('click', () => {
                    // Create HTML content for DOCX
                    const htmlContent = `
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset="UTF-8">
                            <style>
                                body { font-family: 'Times New Roman', serif; font-size: 14pt; line-height: 1.5; }
                                h1 { text-align: center; color: #10b981; font-size: 24pt; margin-bottom: 10pt; }
                                h2 { text-align: center; color: #333; font-size: 18pt; margin: 10pt 0; }
                                p { margin: 5pt 0; }
                                table { border-collapse: collapse; width: 100%; margin: 20pt 0; }
                                table, th, td { border: 1px solid black; padding: 8pt; }
                                .page-break { page-break-before: always; }
                            </style>
                        </head>
                        <body>
                            <div>
                                <h1>PHIẾU BÀI TẬP</h1>
                                <h2>${currentProject.title || 'Bài học'}</h2>
                                <p style="text-align: center;">Môn: ${currentProject.subject || ''} - Lớp: ${currentProject.grade || ''}</p>
                                <hr>
                                ${currentProject.worksheet.student}
                            </div>
                            
                            <div class="page-break">
                                <h1 style="color: #ef4444;">ĐÁP ÁN GIÁO VIÊN</h1>
                                <h2>${currentProject.title || 'Bài học'}</h2>
                                <hr>
                                ${currentProject.worksheet.teacher}
                            </div>
                        </body>
                        </html>
                    `;

                    // Convert HTML to DOCX blob
                    const converted = htmlDocx.asBlob(htmlContent);

                    // Download
                    const link = document.createElement('a');
                    link.href = URL.createObjectURL(converted);
                    link.download = `Phieu_BT_${(currentProject.title || 'BaiHoc').replace(/[^a-zA-Z0-9]/g, '_')}.docx`;
                    link.click();

                    showToast('Đã tải xuống file DOCX!');
                });
            }

            // Save worksheet button
            $('saveWorksheetBtn').addEventListener('click', async () => {
                if (!currentUser) {
                    showToast('Vui lòng đăng nhập để lưu', 'error');
                    return;
                }
                try {
                    await saveToFirebase('worksheet');
                    showToast('Đã lưu phiếu bài tập!');
                } catch (e) {
                    showToast('Lỗi khi lưu: ' + e.message, 'error');
                }
            });

            $('worksheetPreview').style.display = 'block';
            status.textContent = '✓ Đã tạo xong phiếu bài tập!';
            showToast('Tạo phiếu bài tập thành công!');
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi tạo phiếu: ' + e.message, 'error');
        } finally {
            setLoading('generateWorksheetBtn', false);
        }
    });
}

// ========== EDIT WORKSHEET ==========
if ($('editWorksheetBtn')) {
    $('editWorksheetBtn').addEventListener('click', () => {
        const content = $('worksheetContent');
        const isEditing = content.getAttribute('contenteditable') === 'true';

        if (isEditing) {
            content.setAttribute('contenteditable', 'false');
            $('editWorksheetBtn').innerHTML = '<i class="ri-edit-line"></i>';
            if (currentProject.worksheet) {
                currentProject.worksheet.html = content.innerHTML;
            }
            showToast('Đã lưu chỉnh sửa');
        } else {
            content.setAttribute('contenteditable', 'true');
            $('editWorksheetBtn').innerHTML = '<i class="ri-save-line"></i>';
            content.focus();
            showToast('Chế độ chỉnh sửa');
        }
    });
}

// ========== AI GRADING ==========
let currentBase64Img = null;

if ($('uploadGradingZone')) {
    $('uploadGradingZone').addEventListener('click', () => {
        $('assessmentInput').click();
    });
}

if ($('assessmentInput')) {
    $('assessmentInput').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
            currentBase64Img = ev.target.result.split(',')[1];
            $('studentWorkPreview').src = ev.target.result;
            $('studentWorkPreview').style.display = 'block';
            $('gradeBtn').disabled = false;
            showToast('Đã tải ảnh lên, sẵn sàng chấm điểm!');
        };
        reader.readAsDataURL(file);
    });
}

if ($('gradeBtn')) {
    $('gradeBtn').addEventListener('click', async () => {
        if (!currentBase64Img) return;

        const status = $('statusGrading');
        setLoading('gradeBtn', true, 'AI đang chấm...');
        status.textContent = 'Đang phân tích bài làm...';

        const prompt = `
            Bạn là giáo viên đang đánh giá bài làm của học sinh.
            Đề bài tham khảo: "${currentProject.worksheet?.student ? currentProject.worksheet.student.substring(0, 500) : 'Không có đề bài'}...".
            
            Yêu cầu đánh giá:
            1. Đưa ra nhận xét ĐỊNH TÍNH (VD: "Em đã làm xuất sắc!", "Em làm tốt!", "Em cần cố gắng thêm!")
            2. KHÔNG đưa ra điểm số
            3. Chỉ ra điểm mạnh của bài làm
            4. Gợi ý cải thiện (nếu cần)
            5. Động viên, khuyến khích học sinh
            
            Trả về HTML với cấu trúc sau (sử dụng font-family: 'Baloo 2', Arial, sans-serif):
            <div style='padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 15px; color: white; margin: 20px 0;'>
                <h3 style='margin: 0 0 15px 0; font-size: 24px;'>🌟 [Nhận xét tổng quan]</h3>
                <div style='background: rgba(255,255,255,0.1); padding: 15px; border-radius: 10px; margin: 10px 0;'>
                    <h4 style='margin: 0 0 10px 0;'>✨ Điểm mạnh:</h4>
                    <p style='margin: 0;'>[Nội dung]</p>
                </div>
                <div style='background: rgba(255,255,255,0.1); padding: 15px; border-radius: 10px; margin: 10px 0;'>
                    <h4 style='margin: 0 0 10px 0;'>💡 Gợi ý cải thiện:</h4>
                    <p style='margin: 0;'>[Nội dung]</p>
                </div>
                <p style='margin: 15px 0 0 0; font-size: 18px; font-weight: bold;'>🎯 [Lời động viên]</p>
            </div>
        `;

        try {
            const htmlResult = await callGeminiVision(prompt, currentBase64Img);

            // Store grading result (HTML only, no structured data)
            currentProject.gradingResults = currentProject.gradingResults || [];
            currentProject.gradingResults.push({
                studentName: $('studentName').value || 'Học sinh',
                htmlFeedback: htmlResult,
                imageUrl: $('studentWorkPreview').src,
                gradedAt: Date.now()
            });
            currentProject.status = 'graded';

            $('gradingContent').innerHTML = htmlResult;
            $('gradingResult').style.display = 'block';
            status.textContent = '✓ Đã chấm xong!';
            showToast('Chấm bài thành công!');
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi chấm bài: ' + e.message, 'error');
        } finally {
            setLoading('gradeBtn', false);
        }
    });
}

// ========== EXPORT FUNCTIONS (FIXED) ==========
if ($('exportPdfBtn')) {
    $('exportPdfBtn').addEventListener('click', () => {
        const element = document.createElement('div');
        element.style.cssText = 'max-width: 800px; margin: 0 auto; padding: 20px; font-family: "Times New Roman", serif;';

        element.innerHTML = `
            <h1 style="text-align:center; text-transform:uppercase; margin-bottom:20px;">${currentProject.title}</h1>
            <div style="line-height:1.8;">${currentProject.lessonPlan.html}</div>
            ${currentProject.worksheet?.html ? `<div style="page-break-before:always; margin-top:30px;"><h2 style="text-align:center; margin-bottom:20px;">PHIẾU BÀI TẬP</h2><div>${currentProject.worksheet.html}</div></div>` : ''}
        `;

        const opt = {
            margin: [15, 15, 15, 15],
            filename: `${currentProject.title}.pdf`,
            image: { type: 'jpeg', quality: 0.95 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                letterRendering: true,
                width: 800
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        };

        if (typeof html2pdf !== 'undefined') {
            html2pdf().set(opt).from(element).save();
            showToast('Đang xuất PDF...');
        } else {
            showToast('Lỗi: Thư viện html2pdf chưa được tải', 'error');
        }
    });
}

if ($('exportDocxBtn')) {
    $('exportDocxBtn').addEventListener('click', () => {
        const content = document.createElement('div');
        content.style.cssText = 'max-width: 700px; margin: 0 auto;';

        let fullHtml = currentProject.lessonPlan.html;

        if (currentProject.worksheet?.html) {
            fullHtml += `<br><br><hr><h2 style="text-align:center; margin:20px 0;">PHIẾU BÀI TẬP</h2>` + currentProject.worksheet.html;
        }

        content.innerHTML = fullHtml;

        // Fix tables
        content.querySelectorAll('table').forEach(t => {
            t.setAttribute('border', '1');
            t.style.borderCollapse = 'collapse';
            t.style.width = '100%';
            t.style.maxWidth = '650px';
        });
        content.querySelectorAll('td, th').forEach(c => {
            c.style.border = '1px solid black';
            c.style.padding = '8px';
        });

        const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><title>${currentProject.title}</title><style>body{font-family:'Times New Roman';font-size:13pt; max-width:700px; margin:0 auto;} table{max-width:650px !important;}</style></head><body>`;
        const footer = "</body></html>";
        const sourceHTML = header + `<h1 style="text-align:center">${currentProject.title}</h1>` + content.innerHTML + footer;

        const source = 'data:application/vnd.ms-word;charset=utf-8,' + encodeURIComponent(sourceHTML);
        const fileDownload = document.createElement("a");
        document.body.appendChild(fileDownload);
        fileDownload.href = source;
        fileDownload.download = `${currentProject.title}.doc`;
        fileDownload.click();
        document.body.removeChild(fileDownload);

        showToast('Đang xuất Word...');
    });
}

// ========== SAVE TO FIRESTORE HELPER ==========
async function saveToFirebase(type = 'lesson') {
    if (!currentUser) {
        throw new Error('Vui lòng đăng nhập để lưu');
    }

    if (!currentProject.title) {
        throw new Error('Chưa có nội dung để lưu');
    }

    // Use the project manager's save function
    try {
        await saveProjectToFirebase();
        showToast('Đã lưu vào thư viện!');

        // Award XP for saving (+5 XP)
        try {
            await db.collection('users').doc(currentUser.uid).update({
                xp: firebase.firestore.FieldValue.increment(5)
            });
        } catch (xpError) {
            console.warn('Could not update XP:', xpError);
        }

        loadProjectLibrary();
    } catch (error) {
        console.error('Save error:', error);
        throw error;
    }
}

// ========== SAVE TO FIRESTORE ==========
if ($('saveLessonBtn')) {
    $('saveLessonBtn').addEventListener('click', async () => {
        if (!currentUser) {
            showToast('Vui lòng đăng nhập để lưu!', 'error');
            return;
        }

        if (!currentProject.title) {
            showToast('Chưa có nội dung để lưu!', 'error');
            return;
        }

        setLoading('saveLessonBtn', true, 'Đang lưu...');

        const dataToSave = {
            uid: currentUser.uid,
            title: currentProject.title,
            subject: currentProject.subject,
            grade: currentProject.grade,
            lessonHtml: currentProject.lessonPlan?.html || '',
            worksheetHtml: currentProject.worksheet?.html || '',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        try {
            await db.collection('lessons').add(dataToSave);

            // Award XP for saving lesson (+5 XP)
            await db.collection('users').doc(currentUser.uid).update({
                xp: firebase.firestore.FieldValue.increment(5)
            });

            showToast('Đã lưu giáo án vào thư viện! +5 XP');
            loadHistory();
        } catch (error) {
            console.error("Save error:", error);
            showToast('Lỗi khi lưu: ' + error.message, 'error');
        } finally {
            setLoading('saveLessonBtn', false);
        }
    });
}

// ========== LOAD HISTORY ==========
let allLessons = []; // Store all lessons for filtering

function loadHistory() {
    if (!currentUser) return;

    const historyList = $('historyList');
    if (!historyList) return;

    // Query without orderBy to avoid index requirement
    db.collection('lessons')
        .where('uid', '==', currentUser.uid)
        .limit(100)
        .get()
        .then((querySnapshot) => {
            allLessons = []; // Reset

            if (querySnapshot.empty) {
                historyList.innerHTML = `
                    <p class="empty-state">
                        <i class="ri-inbox-line"></i>
                        Chưa có giáo án nào được lưu
                    </p>
                `;
                return;
            }

            // Store all lessons and sort in JavaScript
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                allLessons.push({ id: doc.id, ...data });
            });

            // Sort by createdAt descending in JavaScript
            allLessons.sort((a, b) => {
                const timeA = a.createdAt?.seconds || 0;
                const timeB = b.createdAt?.seconds || 0;
                return timeB - timeA;
            });

            // Render all lessons initially
            renderLessons(allLessons);
        })
        .catch((error) => {
            console.error("Error loading history:", error);
            historyList.innerHTML = `<p style="color:red">Lỗi tải lịch sử: ${error.message}</p>`;
        });
}

function renderLessons(lessons) {
    const historyList = $('historyList');
    if (!historyList) return;

    if (lessons.length === 0) {
        historyList.innerHTML = `
            <p class="empty-state">
                <i class="ri-search-line"></i>
                Không tìm thấy giáo án nào
            </p>
        `;
        return;
    }

    historyList.innerHTML = '';

    lessons.forEach((lesson) => {
        const date = lesson.createdAt ?
            new Date(lesson.createdAt.seconds * 1000).toLocaleDateString('vi-VN') :
            'Vừa xong';

        const card = document.createElement('div');
        card.className = 'history-card';
        card.innerHTML = `
            <h4>${lesson.title}</h4>
            <p><i class="ri-book-line"></i> ${lesson.subject} - ${lesson.grade}</p>
            <p><i class="ri-calendar-line"></i> ${date}</p>
        `;

        card.addEventListener('click', () => {
            if (confirm(`Bạn có muốn mở lại bài "${lesson.title}"?`)) {
                restoreLesson(lesson);
                closeLibraryModal();
            }
        });

        historyList.appendChild(card);
    });
}

// Search functionality
if ($('searchLessons')) {
    $('searchLessons').addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase().trim();

        if (searchTerm === '') {
            renderLessons(allLessons);
            return;
        }

        const filtered = allLessons.filter(lesson => {
            const title = (lesson.title || '').toLowerCase();
            const subject = (lesson.subject || '').toLowerCase();
            const grade = (lesson.grade || '').toLowerCase();

            return title.includes(searchTerm) ||
                subject.includes(searchTerm) ||
                grade.includes(searchTerm);
        });

        renderLessons(filtered);
    });
}

function restoreLesson(data) {
    currentProject.title = data.title;
    currentProject.subject = data.subject;
    currentProject.grade = data.grade;
    currentProject.lessonPlan = {
        html: data.lessonHtml,
        createdAt: data.timestamp || Date.now()
    };
    if (data.worksheetStudent || data.worksheetTeacher) {
        currentProject.worksheet = {
            html: data.worksheetStudent || data.worksheetTeacher || '',
            createdAt: data.timestamp || Date.now()
        };
    }

    $('subject').value = data.subject;
    $('grade').value = data.grade;

    $('lessonTitle').textContent = data.title;
    $('lessonContent').innerHTML = data.lessonHtml;
    $('lessonPreview').style.display = 'block';
    $('completionActions').style.display = 'block';

    // Restore worksheet if available
    if (data.worksheetStudent || data.worksheetTeacher) {
        $('worksheetContent').innerHTML = `
            <div style="font-family: 'Baloo 2', Arial, sans-serif;">
                <div style="margin-bottom: 20px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                    <button id="viewStudentBtn" class="btn btn-primary">Phiếu Học Sinh</button>
                    <button id="viewTeacherBtn" class="btn btn-outline">Đáp Án GV</button>
                </div>
                <div id="worksheetDisplay">${data.worksheetStudent || data.worksheetTeacher || ''}</div>
            </div>
        `;

        // Add toggle functionality
        if ($('viewStudentBtn')) {
            $('viewStudentBtn').addEventListener('click', () => {
                $('worksheetDisplay').innerHTML = currentProject.worksheet?.html || '';
                $('viewStudentBtn').className = 'btn btn-primary';
                $('viewTeacherBtn').className = 'btn btn-outline';
            });
        }

        if ($('viewTeacherBtn')) {
            $('viewTeacherBtn').addEventListener('click', () => {
                $('worksheetDisplay').innerHTML = currentProject.worksheet?.html || '';
                $('viewStudentBtn').className = 'btn btn-outline';
                $('viewTeacherBtn').className = 'btn btn-primary';
            });
        }

        $('worksheetPreview').style.display = 'block';
    }

    currentStep = 3;
    updateStepUI();

    showToast('Đã khôi phục giáo án!');
}

// ========== INITIALIZE ==========
document.addEventListener('DOMContentLoaded', () => {
    updateStepUI();
    console.log('AI4Green Lesson Planner - 3-Step Flow Ready!');
});