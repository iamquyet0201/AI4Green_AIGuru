import { initializeApp } from "https://www.gstatic.com/firebasejs/9.0.0/firebase-app.js";
import { getFirestore, collection, query, where, getDocs, limit } from "https://www.gstatic.com/firebasejs/9.0.0/firebase-firestore.js";

// =============================
// 1. CẤU HÌNH & KHỞI TẠO
// =============================
const CONFIG = {
    DETECT_API: "https://cd475c4581a3.ngrok-free.app/predict/",
    COMPRESSION: { maxWidth: 1024, quality: 0.7 },
    // Đường dẫn từ /detect sang /community
    COMMUNITY_URL: "../community/index.html",

    FIREBASE: {
        apiKey: "AIzaSyChybYZOq1UPBexD0JCCWLCqN6Gt2iOabQ",
        authDomain: "ai4green-final.firebaseapp.com",
        projectId: "ai4green-final",
        storageBucket: "ai4green-final.firebasestorage.app",
        messagingSenderId: "408859376522",
        appId: "1:408859376522:web:6c354652d0178cd99ae673",
        measurementId: "G-6YDH51335W"
    }
};

const app = initializeApp(CONFIG.FIREBASE);
const db = getFirestore(app);

// =============================
// TOAST NOTIFICATION SYSTEM
// =============================
class ToastNotification {
    constructor() {
        this.container = null;
        this.init();
    }

    init() {
        if (!document.querySelector('.toast-container')) {
            this.container = document.createElement('div');
            this.container.className = 'toast-container';
            document.body.appendChild(this.container);
        } else {
            this.container = document.querySelector('.toast-container');
        }
    }

    show(type = 'info', title = '', message = '', duration = 3000) {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;

        const icons = {
            success: 'ri-checkbox-circle-fill',
            error: 'ri-close-circle-fill',
            warning: 'ri-error-warning-fill',
            info: 'ri-information-fill'
        };

        toast.innerHTML = `
            <div class="toast-icon">
                <i class="${icons[type]}"></i>
            </div>
            <div class="toast-content">
                ${title ? `<div class="toast-title">${title}</div>` : ''}
                <div class="toast-message">${message}</div>
            </div>
            <button class="toast-close" aria-label="Close">
                <i class="ri-close-line"></i>
            </button>
            ${duration > 0 ? '<div class="toast-progress"><div class="toast-progress-bar"></div></div>' : ''}
        `;

        this.container.appendChild(toast);

        const closeBtn = toast.querySelector('.toast-close');
        closeBtn.addEventListener('click', () => this.dismiss(toast));

        if (duration > 0) {
            setTimeout(() => this.dismiss(toast), duration);
        }

        return toast;
    }

    dismiss(toast) {
        toast.classList.add('toast-out');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }

    success(title, message, duration = 3000) {
        return this.show('success', title, message, duration);
    }

    error(title, message, duration = 4000) {
        return this.show('error', title, message, duration);
    }

    warning(title, message, duration = 3500) {
        return this.show('warning', title, message, duration);
    }

    info(title, message, duration = 3000) {
        return this.show('info', title, message, duration);
    }
}

const toast = new ToastNotification();

const MATERIAL_VI_MAP = {
    plastic_bottle: "Chai nhựa",
    aluminum_can: "Lon nhôm",
    cardboard: "Bìa carton",
    plastic_bag: "Túi nilon",
    aluminum_caps: "Nắp chai kim loại",
    plastic_cup: "Cốc nhựa",
    paper_cups: "Cốc giấy",
    paper_bag: "Túi giấy",
    milk_bottle: "Hộp sữa/nước",
    combined_plastic: "Bao bì nhựa",
    foil: "Giấy bạc"
};

const BUY_NEW_ITEMS = ["que_xien", "bong_bay", "battery", "light_bulb", "pin", "dao", "keo", "kéo"];

// DOM Elements
const dom = {
    screens: {
        upload: document.getElementById("screenUpload"),
        dashboard: document.getElementById("screenDashboard"),
        guide: document.getElementById("screenGuide")
    },
    steps: {
        upload: document.getElementById("stepUpload"),
        dashboard: document.getElementById("stepDashboard"),
        guide: document.getElementById("stepGuide")
    },
    buttons: {
        pickImage: document.getElementById("pickImageButton"),
        detect: document.getElementById("detectButton"),
        backUpload: document.getElementById("backToUpload"),
        backDashboard: document.getElementById("backToDashboard"),
        manualAdd: document.getElementById("manualMaterialAddBtn"),
        showSuggestions: document.getElementById("btnShowSuggestions"),
        finishProject: document.getElementById("btnFinishProject"),

    },
    inputs: {
        file: document.getElementById("fileInput"),
        manualSelect: document.getElementById("manualMaterialSelect"),
        manualQty: document.getElementById("manualMaterialQty"),
        filterDiff: document.getElementById("filterDifficulty"),
        filterField: document.getElementById("filterField")
    },
    display: {
        statusDot: document.getElementById("statusDot"), statusText: document.getElementById("statusText"),
        materialTable: document.getElementById("materialTableBody"),
        projectList: document.getElementById("projectList"), projectSummary: document.getElementById("projectSummary"),
        guideTitle: document.getElementById("guideTitle"), guideMedia: document.getElementById("guideMediaContainer"),
        guideTime: document.getElementById("guideTimeDisplay"), guideDiff: document.getElementById("guideDiffDisplay"),
        guideMaterials: document.getElementById("guideMaterials"), guideSafety: document.getElementById("guideSafetyAlert"),
        suggestionCTA: document.getElementById("projectSuggestionCTA"), resultsArea: document.getElementById("projectResultsArea")
    }
};

let state = {
    selectedFile: null,
    materialCounts: {},
    materialLabels: {},
    manualInputNeeded: {},
    allProjects: [],
    selectedProject: null,
    isSuggestionShown: false
};

// =============================
// 2. CÁC HÀM TIỆN ÍCH HỆ THỐNG
// =============================

function normalizeKey(name) {
    if (!name) return "";
    return String(name).trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_");
}

function switchScreen(screenName) {
    Object.values(dom.screens).forEach(el => el && el.classList.add("hidden"));
    if (dom.screens[screenName]) {
        dom.screens[screenName].classList.remove("hidden");
        dom.screens[screenName].classList.add("fade-in");
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const steps = ['upload', 'dashboard', 'guide'];
    steps.forEach(key => {
        const el = dom.steps[key]; if (!el) return;
        if (key === screenName) { el.classList.remove("opacity-50", "grayscale"); el.classList.add("step-active"); }
        else if (steps.indexOf(key) < steps.indexOf(screenName)) { el.classList.remove("opacity-50", "grayscale", "step-active"); }
        else { el.classList.remove("step-active"); el.classList.add("opacity-50", "grayscale"); }
    });
}

function setStatus(type, text) {
    if (dom.display.statusDot) {
        let colorClass = 'bg-slate-400'; // default
        if (type === 'loading') colorClass = 'bg-yellow-400 animate-pulse';
        else if (type === 'success') colorClass = 'bg-emerald-500';
        else if (type === 'ready') colorClass = 'bg-emerald-500'; // Green when image selected
        else if (type === 'error') colorClass = 'bg-red-500';

        dom.display.statusDot.className = `w-3 h-3 rounded-full shrink-0 ${colorClass}`;
        dom.display.statusText.textContent = text;
    }
}

function compressImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader(); reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image(); img.src = e.target.result;
            img.onload = () => {
                let w = img.width, h = img.height;
                if (w > CONFIG.COMPRESSION.maxWidth) { h = Math.round((h * CONFIG.COMPRESSION.maxWidth) / w); w = CONFIG.COMPRESSION.maxWidth; }
                const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
                canvas.toBlob((blob) => resolve(new File([blob], file.name, { type: "image/jpeg" })), 'image/jpeg', CONFIG.COMPRESSION.quality);
            };
        }; reader.onerror = reject;
    });
}

// =============================
// 3. LOGIC XỬ LÝ VẬT LIỆU (CORE)
// =============================

function processDetectData(data) {
    state.materialCounts = {};
    state.materialLabels = {};
    state.manualInputNeeded = {};

    const items = data.items || [];
    items.forEach(item => {
        const key = normalizeKey(item.name);
        const label = item.label || MATERIAL_VI_MAP[key] || item.name;
        const qty = item.quantity;
        const isManual = item.manual_input_required;

        state.materialLabels[key] = label;
        state.manualInputNeeded[key] = isManual;
        state.materialCounts[key] = (isManual || qty <= 0) ? 0 : qty;
    });
}

// Hàm cập nhật số lượng và tự động render lại
window.updateQuantity = function (key, change) {
    let currentQty = state.materialCounts[key] || 0;
    let newQty = currentQty + change;

    if (newQty < 0) newQty = 0;

    state.materialCounts[key] = newQty;
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

// Nhập trực tiếp vào ô input
window.handleInputQty = function (key, value) {
    let val = parseInt(value) || 0;
    if (val < 0) val = 0;
    state.materialCounts[key] = val;
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

// Xác nhận Đúng/Sai cho AI
window.verifyMaterial = function (key, isCorrect) {
    if (isCorrect) {
        state.manualInputNeeded[key] = false;
        if ((state.materialCounts[key] || 0) <= 0) state.materialCounts[key] = 1;
    } else {
        delete state.materialCounts[key];
        delete state.manualInputNeeded[key];
        delete state.materialLabels[key];
    }
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

window.removeMaterial = function (key) {
    delete state.materialCounts[key];
    delete state.manualInputNeeded[key];
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

function renderMaterialTable() {
    const tbody = dom.display.materialTable;
    const entries = Object.entries(state.materialCounts);

    if (entries.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="py-10 text-center text-slate-400 font-medium">Chưa có vật liệu nào được ghi nhận.</td></tr>`;
        return;
    }

    tbody.innerHTML = entries.map(([key, count]) => {
        const isManual = state.manualInputNeeded[key];
        const label = state.materialLabels[key] || key;

        // Control số lượng: fix lỗi không tăng/giảm
        const qtyControl = `
        <div class="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
            <button onclick="updateQuantity('${key}', -1)" class="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all text-slate-600 font-bold">-</button>
            <input type="number" value="${count}" min="0" oninput="handleInputQty('${key}', this.value)" 
                   class="w-12 bg-transparent text-center font-bold text-slate-800 border-none focus:ring-0 text-sm" />
            <button onclick="updateQuantity('${key}', 1)" class="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all text-slate-600 font-bold">+</button>
        </div>
      `;

        // Nút xác nhận - Layout dọc để tránh bị cắt trên mobile
        const actionControl = isManual ? `
        <div class="flex flex-col gap-1.5 min-w-[70px]">
            <button onclick="verifyMaterial('${key}', true)" class="bg-emerald-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-600 shadow-sm transition-all flex items-center justify-center gap-1 whitespace-nowrap">
                <i class="ri-check-line text-sm"></i> Đúng
            </button>
            <button onclick="verifyMaterial('${key}', false)" class="bg-red-50 text-red-500 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-all flex items-center justify-center gap-1 whitespace-nowrap">
                <i class="ri-close-line text-sm"></i> Sai
            </button>
        </div>
      ` : `
        <button onclick="removeMaterial('${key}')" class="w-10 h-10 flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
            <i class="ri-delete-bin-6-line text-lg"></i>
        </button>
      `;

        return `
        <tr class="${isManual ? 'bg-amber-50/30' : 'hover:bg-slate-50/50'} border-b border-slate-50 transition-all">
          <td class="py-4 px-3">
            <div class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <div class="w-3 h-3 rounded-full bg-emerald-500 flex-shrink-0"></div>
                <span class="font-bold text-slate-800 text-sm">${label}</span>
              </div>
              ${isManual ? '<div class="flex items-center gap-1 ml-5"><i class="ri-error-warning-line text-amber-500 text-xs"></i><span class="text-amber-600 text-xs font-bold uppercase tracking-wide">Cần bạn xác nhận</span></div>' : ''}
            </div>
          </td>
          <td class="py-4 px-3">
            <div class="flex items-center justify-end gap-3">
              ${qtyControl}
              ${actionControl}
            </div>
          </td>
        </tr>
      `;
    }).join("");
}

// =============================
// 4. FIREBASE & SUGGESTION ENGINE
// =============================

async function fetchAllProjectsFromFirebase() {
    try {
        dom.display.projectSummary.textContent = "Đang kết nối...";

        // Query from projects collection (public read for approved projects)
        const q = query(collection(db, "projects"), limit(100));
        const querySnapshot = await getDocs(q);
        const projects = [];

        querySnapshot.forEach((doc) => {
            const data = doc.data();

            // Note: Removed status filter to show all projects
            // Add back if moderation system is implemented later

            const matObj = {};
            if (Array.isArray(data.materials)) {
                data.materials.forEach(m => matObj[normalizeKey(m)] = 1);
            }
            projects.push({
                id: doc.id,
                name: data.title,
                field: data.field,
                purpose: data.summary,
                difficulty: data.difficulty,
                time: (data.time_minutes || 15) + " phút",
                image: data.image_url,
                materials: matObj,
                materials_list: data.materials_display || data.materials || [],
                iframe: data.content_html || "",
                steps: data.steps || [],
                author_name: data.author_name || "Ẩn danh"
            });
        });

        state.allProjects = projects;
        setupFilters();
        dom.display.projectSummary.textContent = `${projects.length} dự án`;
        console.log(`Loaded ${projects.length} projects from projects collection`);
    } catch (e) {
        console.error("Firebase Sync Error:", e);
        dom.display.projectSummary.textContent = "Ngoại tuyến";
        toast.error("Lỗi", "Không thể tải dự án từ Firebase: " + e.message);
    }
}

// Initialize manual material selector (independent of projects)
function initManualMaterialSelector() {
    const sortedMaterials = Object.entries(MATERIAL_VI_MAP).sort((a, b) => a[1].localeCompare(b[1]));
    if (dom.inputs.manualSelect) {
        dom.inputs.manualSelect.innerHTML = `<option value="">-- Chọn vật liệu --</option>` + sortedMaterials.map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    }
}

function setupFilters() {
    if (!state.allProjects.length) return;
    const uniqueFields = [...new Set(state.allProjects.map(p => p.field).filter(Boolean))];
    if (dom.inputs.filterField) dom.inputs.filterField.innerHTML = `<option value="all">Tất cả lĩnh vực</option>` + uniqueFields.map(p => `<option value="${p}">${p}</option>`).join("");

    [dom.inputs.filterDiff, dom.inputs.filterField].forEach(select => { if (select) select.addEventListener('change', renderProjectList); });
}

/**
 * Advanced Project Scoring Algorithm
 * Calculates multiple metrics for better project matching
 */
function calculateProjectScore(project) {
    const required = project.materials || {};
    const requiredKeys = Object.keys(required).map(normalizeKey);
    const userMaterials = Object.keys(state.materialCounts).filter(k => state.materialCounts[k] > 0);

    let matchCount = 0;
    let missingCount = 0;
    let quantityScore = 0;
    let totalRequired = requiredKeys.length || 1;

    // Calculate matches and quantity score
    requiredKeys.forEach(reqKey => {
        const userHas = state.materialCounts[reqKey] || 0;
        const projectNeeds = required[reqKey] || 1;

        if (userHas > 0) {
            matchCount++;
            // Quantity score: how well user's quantity matches project needs
            const qtyRatio = Math.min(userHas / projectNeeds, 1);
            quantityScore += qtyRatio;
        } else {
            missingCount++;
        }
    });

    // Basic percentage (materials match)
    const percentage = Math.round((matchCount / totalRequired) * 100);

    // Quantity match percentage (how well quantities align)
    const quantityPercentage = Math.round((quantityScore / totalRequired) * 100);

    // Relevance score: how many of user's materials are used
    const userMaterialsUsed = userMaterials.filter(um => requiredKeys.includes(um)).length;
    const relevanceScore = userMaterials.length > 0
        ? (userMaterialsUsed / userMaterials.length) * 100
        : 0;

    // Confidence score: combined metric
    const confidenceScore = Math.round(
        (percentage * 0.5) +           // 50% weight on material match
        (quantityPercentage * 0.3) +   // 30% weight on quantity match
        (relevanceScore * 0.2)         // 20% weight on relevance
    );

    // Difficulty bonus (easier projects get slight boost)
    const difficultyBonus = project.difficulty === 'Dễ' ? 5 :
        project.difficulty === 'Trung bình' ? 2 : 0;

    return {
        matchCount,
        missingCount,
        percentage,
        quantityPercentage,
        relevanceScore: Math.round(relevanceScore),
        confidenceScore: Math.min(confidenceScore + difficultyBonus, 100),
        totalRequired,
        userMaterialsUsed
    };
}

function renderProjectList() {
    if (!state.isSuggestionShown) return;
    const container = dom.display.projectList;
    const userHasItems = Object.keys(state.materialCounts).some(k => state.materialCounts[k] > 0);

    if (!userHasItems) {
        container.innerHTML = `<div class="col-span-full text-center py-16 text-slate-400">Hãy thêm vật liệu để xem gợi ý.</div>`;
        dom.display.projectSummary.textContent = "0 dự án";
        return;
    }

    // Filter projects that have at least one matching material
    let projects = state.allProjects.filter(p => {
        const pMats = Object.keys(p.materials || {}).map(normalizeKey);
        const uMats = Object.keys(state.materialCounts).filter(k => state.materialCounts[k] > 0);
        return pMats.some(mat => uMats.includes(mat));
    });

    // Apply user filters
    const fDiff = dom.inputs.filterDiff.value;
    const fField = dom.inputs.filterField.value;
    projects = projects.filter(p =>
        (fDiff === 'all' || p.difficulty === fDiff) &&
        (fField === 'all' || (p.field || "Khác") === fField)
    );

    // Calculate scores for all projects
    projects = projects.map(p => {
        const score = calculateProjectScore(p);
        return { ...p, ...score };
    });

    // Advanced sorting algorithm
    projects.sort((a, b) => {
        // 1. Prioritize projects with 100% match
        if (a.percentage === 100 && b.percentage !== 100) return -1;
        if (b.percentage === 100 && a.percentage !== 100) return 1;

        // 2. Sort by confidence score (primary metric)
        if (b.confidenceScore !== a.confidenceScore) {
            return b.confidenceScore - a.confidenceScore;
        }

        // 3. If confidence is same, prefer higher material match
        if (b.percentage !== a.percentage) {
            return b.percentage - a.percentage;
        }

        // 4. If still tied, prefer fewer missing items
        if (a.missingCount !== b.missingCount) {
            return a.missingCount - b.missingCount;
        }

        // 5. Finally, prefer higher relevance (uses more of user's materials)
        return b.relevanceScore - a.relevanceScore;
    });

    if (projects.length === 0) {
        container.innerHTML = `<div class="col-span-full text-center py-16 text-slate-400">Không tìm thấy dự án phù hợp với vật liệu hiện có.</div>`;
        dom.display.projectSummary.textContent = "0 dự án";
        return;
    }

    container.innerHTML = projects.map(p => {
        // Enhanced badge with confidence score
        let badge = p.percentage === 100
            ? `<div class="absolute top-3 right-3 bg-emerald-500 text-white text-[10px] font-black px-2 py-1 rounded-lg shadow-lg">ĐỦ VẬT LIỆU</div>`
            : `<div class="absolute top-3 right-3 bg-amber-500 text-white text-[10px] font-black px-2 py-1 rounded-lg shadow-lg">THIẾU ${p.missingCount} MÓN</div>`;

        // Confidence indicator
        let confidenceBadge = '';
        if (p.confidenceScore >= 80) {
            confidenceBadge = `<div class="absolute top-3 left-3 bg-blue-500 text-white text-[10px] font-black px-2 py-1 rounded-lg shadow-lg">⭐ ${p.confidenceScore}%</div>`;
        }

        return `
      <div class="project-card group bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden cursor-pointer flex flex-col hover:shadow-2xl hover:border-emerald-100 transition-all duration-300" data-id="${p.id}">
          <div class="relative h-48 overflow-hidden shrink-0">
              <img src="${p.image || 'https://placehold.co/600x400'}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700">
              ${confidenceBadge}
              ${badge}
          </div>
          <div class="p-6 flex flex-col flex-grow">
              <h4 class="font-bold text-slate-800 text-lg mb-2 line-clamp-1">${p.name}</h4>
              <p class="text-sm text-slate-500 line-clamp-2 mb-3 h-10 leading-relaxed">${p.purpose || 'Dự án tái chế thân thiện môi trường'}</p>
              <div class="flex items-center gap-2 mb-4 text-xs text-slate-400">
                  <i class="ri-user-line"></i>
                  <span class="font-medium">${p.author_name}</span>
              </div>
              <div class="mt-auto">
                <div class="flex justify-between text-[10px] font-black text-slate-400 mb-2 uppercase tracking-widest">
                    <span>Độ phù hợp</span>
                    <span>${p.confidenceScore}%</span>
                </div>
                <div class="w-full bg-slate-50 rounded-full h-2.5">
                    <div class="bg-primary-gradient h-full rounded-full transition-all duration-1000 ease-out" style="width: ${p.confidenceScore}%"></div>
                </div>
                <div class="mt-2 text-[9px] text-slate-400 flex justify-between">
                    <span>Vật liệu: ${p.matchCount}/${p.totalRequired}</span>
                    <span>Sử dụng: ${p.userMaterialsUsed}/${Object.keys(state.materialCounts).filter(k => state.materialCounts[k] > 0).length}</span>
                </div>
              </div>
          </div>
      </div>`;
    }).join("");

    dom.display.projectSummary.textContent = `${projects.length} dự án`;
}



// =============================
// 6. HƯỚNG DẪN CHI TIẾT
// =============================

function showGuide(projectId) {
    const project = state.allProjects.find(p => String(p.id) === String(projectId));
    if (!project) return;

    state.selectedProject = project;
    dom.display.guideTitle.textContent = project.name;
    if (dom.display.guideTime) dom.display.guideTime.textContent = project.time;
    if (dom.display.guideDiff) dom.display.guideDiff.textContent = project.difficulty;

    const mediaContainer = dom.display.guideMedia;
    mediaContainer.innerHTML = "";

    if (project.iframe && project.iframe.trim() !== "") {
        mediaContainer.innerHTML = project.iframe.replace(/width="[^"]*"/, 'width="100%"').replace(/height="[^"]*"/, 'height="100%"');
    } else if (project.steps && project.steps.length > 0) {
        const stepsHtml = project.steps.map(step => `
            <div class="flex flex-col md:flex-row gap-8 mb-10 border-b border-slate-50 pb-8 last:border-0">
                <div class="w-full md:w-5/12 shrink-0"><img src="${step.image}" class="w-full h-56 object-cover rounded-3xl border border-slate-100 shadow-md"></div>
                <div class="w-full md:w-7/12"><h5 class="font-black text-emerald-600 mb-3 text-xl tracking-tight">BƯỚC ${step.order}</h5><p class="text-slate-700 leading-loose text-base">${step.text || step.description}</p></div>
            </div>`).join("");
        mediaContainer.innerHTML = `<div class="p-8 bg-white rounded-3xl h-full overflow-y-auto custom-scrollbar">${stepsHtml}</div>`;
    } else {
        mediaContainer.innerHTML = `<div class="flex flex-col items-center justify-center h-full bg-slate-50 text-slate-300 aspect-video rounded-3xl border-2 border-dashed border-slate-100">
            <i class="ri-article-line text-5xl mb-3"></i><span class="font-bold">Đang soạn nội dung hướng dẫn...</span>
        </div>`;
    }

    const matListHtml = (project.materials_list || []).map(m => `
        <li class="flex items-center gap-4 py-3 border-b border-slate-50 last:border-0 font-bold text-slate-600">
            <i class="ri-checkbox-circle-fill text-emerald-500 text-xl"></i> ${m}
        </li>`).join("");
    dom.display.guideMaterials.innerHTML = matListHtml || "<li>Đang lấy dữ liệu...</li>";

    const warnings = (project.materials_list || []).filter(m => BUY_NEW_ITEMS.some(danger => String(m).toLowerCase().includes(danger)));
    dom.display.guideSafety.innerHTML = warnings.length > 0 ? `
        <div class="p-5 bg-red-50 border border-red-100 rounded-3xl flex gap-5 items-center">
            <div class="w-12 h-12 bg-red-500 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-lg animate-pulse">
                <i class="ri-shield-flash-fill text-2xl"></i>
            </div>
            <div>
                <h4 class="font-black text-red-700 text-xs uppercase mb-1 tracking-widest">An toàn là trên hết</h4>
                <p class="text-sm text-red-600 font-medium">Lưu ý khi dùng: ${warnings.join(", ")}.</p>
            </div>
        </div>` : "";

    if (dom.buttons.finishProject) dom.buttons.finishProject.disabled = false;
    switchScreen('guide');
}

// =============================
// 7. SỰ KIỆT KHỞI CHẠY (EVENTS)
// =============================

document.addEventListener("DOMContentLoaded", async () => {
    // Initialize manual material selector immediately (doesn't depend on Firebase)
    initManualMaterialSelector();

    // Fetch projects directly from public collection (no auth needed)
    await fetchAllProjectsFromFirebase();

    // Get dropZone element
    const dropZone = document.getElementById('dropZone');

    // Drag & Drop Handlers
    if (dropZone) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.add('border-emerald-500', 'bg-emerald-50');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.remove('border-emerald-500', 'bg-emerald-50');
            }, false);
        });

        dropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                handleFileSelect(files[0]);
            }
        }, false);

        // Click to select
        dropZone.addEventListener('click', () => {
            dom.inputs.file.click();
        });
    }

    // File input change handler
    function handleFileSelect(file) {
        if (file && file.type.startsWith('image/')) {
            state.selectedFile = file;
            dom.buttons.detect.disabled = false;
            setStatus("ready", `Đã chọn: ${file.name}`);
        } else {
            toast.error("Lỗi", "Vui lòng chọn file ảnh (JPG, PNG, WEBP)");
        }
    }

    // Pick & File Change
    dom.buttons.pickImage.addEventListener("click", () => dom.inputs.file.click());
    dom.inputs.file.addEventListener("change", (e) => {
        if (e.target.files[0]) {
            handleFileSelect(e.target.files[0]);
        }
    });

    // Nút Detect AI
    dom.buttons.detect.addEventListener("click", async () => {
        if (!state.selectedFile) return;
        const btn = dom.buttons.detect;
        btn.disabled = true;
        btn.innerHTML = `<i class="ri-loader-4-line animate-spin mr-2"></i> Đang nhận diện...`;

        try {
            const compressed = await compressImage(state.selectedFile);
            const fd = new FormData();
            fd.append("file", compressed);

            const res = await fetch(CONFIG.DETECT_API, {
                method: "POST",
                body: fd,
                headers: {
                    'ngrok-skip-browser-warning': 'true'
                }
            });

            // Check response status BEFORE parsing JSON
            if (!res.ok) {
                const errorText = await res.text();
                console.error("API Error Response:", res.status, errorText);
                throw new Error(`API returned ${res.status}: ${errorText}`);
            }

            const data = await res.json();

            // Check for safety block after successful JSON parse
            if (data.error === "SAFETY_BLOCKED") {
                toast.error("Lỗi an toàn", "Hình ảnh vi phạm quy tắc an toàn. Vui lòng chọn ảnh khác.");
                btn.disabled = false;
                btn.innerHTML = "Thử lại";
                return;
            }

            processDetectData(data);
            renderMaterialTable();
            setStatus("success", "Nhận diện hoàn tất!");
            setTimeout(() => { switchScreen('dashboard'); btn.disabled = false; btn.innerHTML = "Phân tích ngay"; }, 600);
        } catch (e) {
            console.error("Detection Error:", e);
            toast.error("Lỗi kết nối", `Không thể kết nối Server AI: ${e.message}`);
            btn.disabled = false;
            btn.innerHTML = "Thử lại";
        }
    });

    // Gợi ý sản phẩm
    dom.buttons.showSuggestions.addEventListener("click", () => {
        state.isSuggestionShown = true;
        dom.display.suggestionCTA.classList.add("hidden");
        dom.display.resultsArea.classList.remove("hidden");
        renderProjectList();
        dom.display.resultsArea.scrollIntoView({ behavior: 'smooth' });
    });

    // Click project
    dom.display.projectList.addEventListener('click', (e) => {
        const card = e.target.closest('.project-card');
        if (card) showGuide(card.getAttribute('data-id'));
    });

    // Add thủ công
    dom.buttons.manualAdd.addEventListener("click", () => {
        const k = dom.inputs.manualSelect.value, q = parseInt(dom.inputs.manualQty.value) || 1;
        if (k) {
            state.materialCounts[k] = (state.materialCounts[k] || 0) + q;
            state.materialLabels[k] = MATERIAL_VI_MAP[k];
            state.manualInputNeeded[k] = false;
            renderMaterialTable();
            // Auto-update projects if already shown
            if (state.isSuggestionShown) renderProjectList();
        }
    });

    // [QUAN TRỌNG] NÚT HOÀN THÀNH -> HIỂN THỊ DIALOG VÀ CHUYỂN ĐẾN CỘNG ĐỒNG
    dom.buttons.finishProject.addEventListener("click", () => {
        const projectName = state.selectedProject?.name || "dự án";

        // Show completion message with sharing option
        const shouldShare = confirm(`🎉 Chúc mừng bạn đã hoàn thành "${projectName}"!\n\nBạn có muốn chia sẻ thành quả của mình với cộng đồng không?`);

        if (shouldShare) {
            // Save completion data to sessionStorage
            sessionStorage.setItem('completedProject', JSON.stringify({
                projectName: projectName,
                completedAt: new Date().toISOString()
            }));

            // Show success message
            toast.success("Hoàn thành!", "Đang chuyển đến trang cộng đồng để chia sẻ...", 2000);

            // Redirect to community quick post
            setTimeout(() => {
                window.location.href = CONFIG.COMMUNITY_URL + "?action=share";
            }, 2000);
        } else {
            // Just show success and option to do another project
            const doAnother = confirm("🎉 Tuyệt vời! Bạn có muốn làm dự án khác không?");

            if (doAnother) {
                switchScreen('dashboard');
            }
        }
    });



    dom.buttons.backUpload.addEventListener("click", () => switchScreen('upload'));
    dom.buttons.backDashboard.addEventListener("click", () => switchScreen('dashboard'));


    switchScreen('upload');
});