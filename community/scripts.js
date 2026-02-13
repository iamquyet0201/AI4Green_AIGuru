import { initializeApp } from "https://www.gstatic.com/firebasejs/9.0.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.0.0/firebase-auth.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, where, updateDoc, doc, arrayUnion, arrayRemove, increment, getDoc, getDocs, setDoc, limit } from "https://www.gstatic.com/firebasejs/9.0.0/firebase-firestore.js";

// ============================================================
// 1. CẤU HÌNH HỆ THỐNG
// ============================================================

const firebaseConfig = {
    apiKey: "AIzaSyChybYZOq1UPBexD0JCCWLCqN6Gt2iOabQ",
    authDomain: "ai4green-final.firebaseapp.com",
    projectId: "ai4green-final",
    storageBucket: "ai4green-final.firebasestorage.app",
    messagingSenderId: "408859376522",
    appId: "1:408859376522:web:6c354652d0178cd99ae673",
    measurementId: "G-6YDH51335W"
};

// [CẤU HÌNH ADMIN] Thay email của bạn vào đây để có tích xanh
const ADMIN_EMAILS = ["doducquyetlop5a@gmail.com"];

// KEY CỦA IMGBB (Dùng để lấy link ảnh)
const IMGBB_API_KEY = "4e77835b8b89c436c2a1570bde759294";

const STANDARD_MATERIALS = [
    { key: "plastic_bottle", label: "Chai nhựa" },
    { key: "aluminum_can", label: "Lon nhôm" },
    { key: "cardboard", label: "Bìa carton" },
    { key: "plastic_bag", label: "Túi nilon" },
    { key: "aluminum_caps", label: "Nắp chai kim loại" },
    { key: "plastic_cup", label: "Cốc nhựa" },
    { key: "paper_cups", label: "Cốc giấy" },
    { key: "paper_bag", label: "Túi giấy" },
    { key: "milk_bottle", label: "Hộp sữa/nước" },
    { key: "combined_plastic", label: "Bao bì nhựa" },
    { key: "foil", label: "Giấy bạc" }
];

// INIT APP
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;
let currentSelectedMaterials = [];

// DOM ELEMENTS
const views = {
    feed: document.getElementById('feedView'),
    profile: document.getElementById('profileView'),
    create: document.getElementById('createProjectView'),
    quickPost: document.getElementById('quickPostView'),
    explore: document.getElementById('exploreView'),
    notifications: document.getElementById('notificationsView'),
    settings: document.getElementById('settingsView')
};

// ============================================================
// QUICK POST FUNCTIONS
// ============================================================

let quickPostImageFile = null;
let quickPostSelectedTags = [];

window.previewQuickPostImage = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validate
    if (!file.type.startsWith('image/')) {
        alert('Vui lòng chọn file ảnh!');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.');
        return;
    }

    quickPostImageFile = file;

    // Preview
    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = document.getElementById('quickPostImagePreview');
        const uploadArea = document.getElementById('quickPostImageArea');
        preview.src = e.target.result;
        preview.classList.remove('hidden');
        uploadArea.style.display = 'none';
    };
    reader.readAsDataURL(file);
};

window.toggleQuickTag = (button, tag) => {
    button.classList.toggle('active');
    const index = quickPostSelectedTags.indexOf(tag);
    if (index > -1) {
        quickPostSelectedTags.splice(index, 1);
    } else {
        quickPostSelectedTags.push(tag);
    }
};

window.submitQuickPost = async () => {
    if (!currentUser) return alert('Vui lòng đăng nhập!');

    const caption = document.getElementById('quickPostCaption').value.trim();

    if (!quickPostImageFile) {
        return alert('Vui lòng chọn ảnh!');
    }

    if (!caption) {
        return alert('Vui lòng nhập mô tả!');
    }

    const submitBtn = event.target;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="ri-loader-4-line spin-icon"></i> Đang đăng...';

    try {
        // Upload image to ImgBB
        const imageUrl = await uploadImageToImgBB(quickPostImageFile);

        if (!imageUrl) {
            throw new Error('Không thể tải ảnh lên');
        }

        // Create post
        await addDoc(collection(db, "posts"), {
            type: 'quick_post',
            image_url: imageUrl,
            title: caption.substring(0, 100),
            summary: caption,
            tags: quickPostSelectedTags,
            author_id: currentUser.uid,
            author_name: currentUser.displayName,
            author_photo: currentUser.photoURL,
            created_at: Date.now(),
            likes: [],
            executions: 0
        });

        // Award XP for posting (+5 XP)
        const userRef = doc(db, "users", currentUser.uid);
        await updateDoc(userRef, {
            xp: increment(5)
        });

        alert('Đăng bài thành công! +5 XP 🎉');

        // Reset form
        document.getElementById('quickPostCaption').value = '';
        document.getElementById('quickPostImageInput').value = '';
        document.getElementById('quickPostImagePreview').classList.add('hidden');
        document.getElementById('quickPostImageArea').style.display = 'flex';
        quickPostImageFile = null;
        quickPostSelectedTags = [];
        document.querySelectorAll('.tag-btn').forEach(btn => btn.classList.remove('active'));

        // Go back to feed
        window.switchTab('feed');

    } catch (error) {
        console.error('Error posting:', error);
        alert('Lỗi: ' + error.message);
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="ri-send-plane-fill"></i> Đăng bài';
    }
};

// ============================================================
// EXPLORE & FILTER FUNCTIONS
// ============================================================

window.filterExplore = (filter) => {
    // Update active filter tag
    document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
    event.target.closest('.filter-tag').classList.add('active');

    // Load explore feed based on filter
    loadExploreFeed(filter);
};

async function loadExploreFeed(filter = 'all') {
    const exploreList = document.getElementById('exploreList');
    if (!exploreList) return;

    try {
        let allPosts = [];

        // Determine if filtering by tag (for quick posts) or difficulty (for projects)
        const isTagFilter = filter.startsWith('tag_');
        const isDifficultyFilter = ['easy', 'medium', 'hard'].includes(filter);

        // Fetch PROJECTS (recycling projects)
        if (!isTagFilter) {
            let projectsQuery;
            if (isDifficultyFilter) {
                const difficultyMap = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' };
                projectsQuery = query(
                    collection(db, "projects"),
                    where("difficulty", "==", difficultyMap[filter]),
                    limit(50)
                );
            } else {
                projectsQuery = query(collection(db, "projects"), limit(50));
            }

            const projectsSnapshot = await getDocs(projectsQuery);
            const projects = projectsSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                postType: 'project' // Mark as project
            }));
            allPosts = allPosts.concat(projects);
        }

        // Fetch QUICK POSTS
        if (!isDifficultyFilter) {
            let postsQuery;
            if (isTagFilter) {
                // Extract tag name from filter (e.g., 'tag_recycle' -> 'Tái chế')
                const tagMap = {
                    'tag_recycle': 'Tái chế',
                    'tag_diy': 'DIY',
                    'tag_creative': 'Sáng tạo',
                    'tag_green': 'Xanh'
                };
                const tagName = tagMap[filter];
                postsQuery = query(
                    collection(db, "posts"),
                    where("tags", "array-contains", tagName),
                    limit(50)
                );
            } else {
                postsQuery = query(collection(db, "posts"), limit(50));
            }

            const postsSnapshot = await getDocs(postsQuery);
            const quickPosts = postsSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                postType: 'quick_post' // Mark as quick post
            }));
            allPosts = allPosts.concat(quickPosts);
        }

        // Sort in JavaScript
        if (filter === 'trending') {
            // Sort by likes (most liked first)
            allPosts.sort((a, b) => {
                const likesA = (a.likes || []).length;
                const likesB = (b.likes || []).length;
                return likesB - likesA;
            });
        } else {
            // Sort by creation time (newest first)
            allPosts.sort((a, b) => {
                const timeA = a.created_at || 0;
                const timeB = b.created_at || 0;
                return timeB - timeA;
            });
        }

        // Limit to 20 after sorting
        allPosts = allPosts.slice(0, 20);

        // Render posts
        exploreList.innerHTML = '';
        if (allPosts.length === 0) {
            exploreList.innerHTML = '<p style="text-align:center;color:var(--text-3);padding:40px;">Không có bài viết nào.</p>';
        } else {
            allPosts.forEach(post => {
                exploreList.innerHTML += renderPostCard(post);
            });
        }

    } catch (error) {
        console.error('Error loading explore feed:', error);
        exploreList.innerHTML = '<p style="text-align:center;color:#e74c3c;padding:40px;">Lỗi khi tải dữ liệu.</p>';
    }
}

// Initialize settings view
function initSettings() {
    if (currentUser) {
        const emailEl = document.getElementById('settingsEmail');
        if (emailEl) {
            emailEl.textContent = currentUser.email || 'Chưa cập nhật';
        }
    }
}
const stepsContainer = document.getElementById('projectStepsContainer');
const addStepBtn = document.getElementById('addStepBtn');
const feedList = document.getElementById('feedList');
const feedSpinner = document.getElementById('feedLoadingSpinner');

// ============================================================
// 2. LOGIC CHỌN VẬT LIỆU
// ============================================================

function initMaterialSelector() {
    const select = document.getElementById('materialSelect');
    const btnAdd = document.getElementById('btnAddMaterial');
    if (!select || !btnAdd) return;

    select.innerHTML = "";
    STANDARD_MATERIALS.forEach(mat => {
        const option = document.createElement('option');
        option.value = mat.key;
        option.innerText = mat.label;
        select.appendChild(option);
    });

    btnAdd.addEventListener('click', () => {
        const key = select.value;
        const label = select.options[select.selectedIndex].text;
        const qtyInput = document.getElementById('materialQty');
        const qty = parseInt(qtyInput.value);

        if (qty <= 0 || isNaN(qty)) return alert("Số lượng phải lớn hơn 0");

        const existingIndex = currentSelectedMaterials.findIndex(m => m.key === key);
        if (existingIndex >= 0) {
            currentSelectedMaterials[existingIndex].qty += qty;
        } else {
            currentSelectedMaterials.push({ key, label, qty });
        }
        qtyInput.value = 1;
        renderSelectedMaterials();
    });
}

function renderSelectedMaterials() {
    const container = document.getElementById('selectedMaterialsList');
    if (!container) return;
    container.innerHTML = "";
    if (currentSelectedMaterials.length === 0) {
        container.innerHTML = `<p class="empty-note">Chưa có vật liệu nào được chọn.</p>`;
        return;
    }
    currentSelectedMaterials.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'mat-selected-item';
        div.innerHTML = `
            <div class="mat-item-info"><span>${item.label}</span> <span class="mat-item-qty">x${item.qty}</span></div>
            <button class="btn-remove-mat" onclick="window.removeMaterial(${index})"><i class="ri-delete-bin-line"></i></button>
        `;
        container.appendChild(div);
    });
}

window.removeMaterial = (index) => {
    currentSelectedMaterials.splice(index, 1);
    renderSelectedMaterials();
};

// ============================================================
// 3. HÀM UPLOAD ẢNH LÊN IMGBB
// ============================================================

async function uploadImageToImgBB(file) {
    if (!file) return null;
    try {
        const formData = new FormData();
        formData.append("image", file);
        const response = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
            method: "POST", body: formData
        });
        const result = await response.json();

        if (result.success) {
            return result.data.url;
        } else {
            throw new Error("ImgBB Error: " + (result.error ? result.error.message : "Unknown error"));
        }
    } catch (error) {
        console.error("Lỗi Upload Ảnh:", error);
        alert("Không thể tải ảnh lên. Vui lòng kiểm tra mạng.");
        return null;
    }
}

// ============================================================
// 4. DATA FEED (CÓ TÍCH XANH & PHÂN QUYỀN)
// ============================================================

function initDataListener() {
    // Query 1: Quick Posts (PUBLIC - anyone can read)
    const postsQuery = query(
        collection(db, "posts"),
        limit(50)
    );

    let allPosts = [];

    // Always load posts (public read)
    getDocs(postsQuery).then((snapshot) => {
        const posts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        allPosts = posts;

        // If user is logged in, also load recycling projects
        if (currentUser) {
            const projectsQuery = query(
                collection(db, "projects"),
                limit(50)
            );

            getDocs(projectsQuery).then((projectsSnapshot) => {
                const projects = projectsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                allPosts = [...posts, ...projects];

                // Sort by created_at descending
                allPosts.sort((a, b) => {
                    const timeA = a.created_at || 0;
                    const timeB = b.created_at || 0;
                    return timeB - timeA;
                });

                renderFeed(allPosts);
            }).catch((error) => {
                console.error("Error loading projects:", error);
                // Just show posts if projects fail
                allPosts.sort((a, b) => {
                    const timeA = a.created_at || 0;
                    const timeB = b.created_at || 0;
                    return timeB - timeA;
                });
                renderFeed(allPosts);
            });
        } else {
            // Guest mode - only show posts
            allPosts.sort((a, b) => {
                const timeA = a.created_at || 0;
                const timeB = b.created_at || 0;
                return timeB - timeA;
            });
            renderFeed(allPosts);
        }
    }).catch((error) => {
        console.error("Error loading posts:", error);
        if (feedList) {
            feedList.innerHTML = `<div style="text-align:center;padding:40px;color:#ef4444">Lỗi tải dữ liệu: ${error.message}</div>`;
        }
    });
}

// Helper function to render a single post card
function renderPostCard(post) {
    let timeStr = "Vừa xong";
    if (post.created_at) {
        timeStr = new Date(post.created_at).toLocaleDateString('vi-VN');
    }

    const isLiked = currentUser && post.likes && post.likes.includes(currentUser.uid);
    const likeCount = post.likes ? post.likes.length : 0;
    const execCount = post.executions || 0;

    // --- LOGIC TÍCH XANH ---
    const isVerified = post.is_verified || (post.type === 'system');
    const verifiedBadge = isVerified
        ? `<i class="ri-verified-badge-fill" style="color: #27ae60; font-size: 1rem; margin-left: 4px; vertical-align: middle;" title="Đã xác minh"></i>`
        : '';

    const displayTitle = post.title || "Dự án mới";
    const displayDesc = post.summary || "";
    const displayImage = post.image_url || "";
    const authorName = post.author_name || "Ẩn danh";
    const authorAvatar = post.author_avatar || post.author_photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(authorName)}&background=27ae60&color=fff&size=45`;

    // FIX: Determine correct post type for toggleLike
    const postType = post.type === 'quick_post' || post.postType === 'quick_post' ? 'quick_post' : 'project';

    return `
        <div class="post-card" id="post-${post.id}">
            <div class="post-header" style="display:flex;align-items:center;gap:10px;margin-bottom:15px">
                <img src="${authorAvatar}" style="width:45px;height:45px;border-radius:50%; object-fit:cover;">
                <div>
                    <div style="font-weight:700;font-size:1.1rem; display:flex; align-items:center">
                        ${authorName} ${verifiedBadge}
                    </div>
                    <small style="color:#999">${timeStr} • ${post.type === 'system' ? 'Hệ thống' : post.type === 'quick_post' ? 'Chia sẻ' : 'Cộng đồng'}</small>
                </div>
            </div>
            <div style="margin-bottom:10px;">
                <h3 style="margin:0;font-size:1.2rem">${displayTitle}</h3>
                <p style="margin-top:5px;line-height:1.5;color:#555">${displayDesc}</p>
            </div>
            ${displayImage ? `<img src="${displayImage}" style="width:100%; border-radius:12px; margin-bottom:15px; object-fit:cover; max-height:500px;" onerror="this.style.display='none'">` : ''}
            
            <div class="action-bar">
                <button class="btn-action ${isLiked ? 'liked' : ''}" onclick="window.toggleLike('${post.id}', '${postType}')">
                    <i class="${isLiked ? 'ri-heart-3-fill' : 'ri-heart-3-line'}" style="font-size:1.2rem"></i> ${likeCount}
                </button>
                ${postType === 'quick_post' ? '' : `
                <button class="btn-action" onclick="window.viewGuideDetails('${post.id}')">
                    <i class="ri-book-open-line" style="font-size:1.2rem"></i> Xem
                </button>
                <button class="btn-action" onclick="window.executeProject('${post.id}')">
                    <i class="ri-checkbox-circle-line" style="font-size:1.2rem"></i> ${execCount}
                </button>
                `}
            </div>
        </div>`;
}

function renderFeed(posts) {
    if (feedSpinner) feedSpinner.style.display = 'none';
    if (!feedList) return;
    feedList.innerHTML = "";

    // Show all posts (quick_post, community projects, system projects)
    const displayPosts = posts.filter(p => {
        // Show quick posts
        if (p.type === 'quick_post') return true;
        // Show community projects
        if (p.type === 'community') return true;
        // Show verified system projects
        if (p.type === 'system' && p.is_verified) return true;
        return false;
    });

    if (displayPosts.length === 0) {
        feedList.innerHTML = `<div style="text-align:center;padding:40px; color:#777">Chưa có bài viết nào. Hãy là người đầu tiên!</div>`;
        return;
    }

    displayPosts.forEach(post => {
        feedList.innerHTML += renderPostCard(post);
    });
}



// ============================================================
// 5. LOGIC SUBMIT (CÓ CHECK ADMIN)
// ============================================================


function addStep() {
    if (!stepsContainer) return;
    const index = stepsContainer.children.length + 1;
    const stepDiv = document.createElement('div');
    stepDiv.className = 'project-step';
    stepDiv.innerHTML = `
        <h4 style="margin-bottom:10px;display:inline-block;background:#333;color:white;padding:5px 10px;border-radius:20px;font-size:0.9rem">Bước ${index}</h4>
        <label style="display:block; font-size:0.9rem; margin-bottom:5px; color:#666">Ảnh minh họa (nếu có):</label>
        <div class="step-image-upload-zone" data-step="${index}">
            <div class="step-upload-content">
                <i class="ri-image-add-line"></i>
                <p>Kéo thả ảnh vào đây hoặc click để chọn</p>
                <small>Hoặc Ctrl+V để dán ảnh</small>
            </div>
            <img class="step-image-preview hidden" alt="Preview">
            <button type="button" class="remove-step-image-btn hidden">
                <i class="ri-close-circle-fill"></i>
            </button>
        </div>
        <input type="file" class="hidden step-imageFile" accept="image/*">
        <textarea class="post-input step-description" placeholder="Mô tả chi tiết..."></textarea>
        ${index > 1 ? '<button class="remove-step-btn" type="button"><i class="ri-close-line"></i></button>' : ''}
    `;
    stepsContainer.appendChild(stepDiv);

    // Setup image upload for this step
    setupStepImageUpload(stepDiv, index);

    stepDiv.querySelector('.remove-step-btn')?.addEventListener('click', () => {
        stepsContainer.removeChild(stepDiv);
        stepsContainer.querySelectorAll('.project-step').forEach((s, i) => {
            s.querySelector('h4').innerText = `Bước ${i + 1}`;
            s.querySelector('.step-image-upload-zone').dataset.step = i + 1;
        });
    });
}

// Setup drag-drop and paste for step images
function setupStepImageUpload(stepDiv, stepIndex) {
    const uploadZone = stepDiv.querySelector('.step-image-upload-zone');
    const fileInput = stepDiv.querySelector('.step-imageFile');
    const preview = stepDiv.querySelector('.step-image-preview');
    const removeBtn = stepDiv.querySelector('.remove-step-image-btn');
    const uploadContent = stepDiv.querySelector('.step-upload-content');

    // Click to select
    uploadZone.addEventListener('click', (e) => {
        if (e.target === removeBtn || removeBtn.contains(e.target)) return;
        fileInput.click();
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleStepImageFile(file, stepDiv);
    });

    // Drag and drop
    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('drag-over');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('drag-over');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleStepImageFile(file, stepDiv);
        } else {
            alert('Vui lòng chọn file ảnh!');
        }
    });

    // Paste support - focus on this step when clicking textarea
    const textarea = stepDiv.querySelector('.step-description');
    textarea.addEventListener('focus', () => {
        stepDiv.dataset.activeStep = 'true';
    });

    textarea.addEventListener('blur', () => {
        delete stepDiv.dataset.activeStep;
    });

    // Remove button
    if (removeBtn) {
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            fileInput.value = '';
            preview.classList.add('hidden');
            removeBtn.classList.add('hidden');
            uploadContent.style.display = 'block';
        });
    }
}

// Handle step image file
function handleStepImageFile(file, stepDiv) {
    if (!file.type.startsWith('image/')) {
        alert('Vui lòng chọn file ảnh!');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.');
        return;
    }

    const fileInput = stepDiv.querySelector('.step-imageFile');
    const preview = stepDiv.querySelector('.step-image-preview');
    const removeBtn = stepDiv.querySelector('.remove-step-image-btn');
    const uploadContent = stepDiv.querySelector('.step-upload-content');

    // Create a new FileList with the file
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    fileInput.files = dataTransfer.files;

    // Preview
    const reader = new FileReader();
    reader.onload = (e) => {
        preview.src = e.target.result;
        preview.classList.remove('hidden');
        removeBtn.classList.remove('hidden');
        uploadContent.style.display = 'none';
    };
    reader.readAsDataURL(file);
}

// Global paste handler for step images - IMPROVED
document.addEventListener('paste', (e) => {
    const createView = document.getElementById('createProjectView');
    if (!createView || createView.classList.contains('hidden')) return;

    // Check if user is pasting into basic info section (thumbnail area)
    const stepsSection = document.getElementById('projectStepsContainer');
    const focusedElement = document.activeElement;

    // If not focused in steps section, don't handle step paste
    if (stepsSection && stepsSection.contains(focusedElement)) {
        // Check if there are any steps at all
        const hasSteps = document.querySelectorAll('.project-step').length > 0;
        if (!hasSteps) return; // No steps yet, definitely not for us

        // If focused element is not a step textarea, skip
        if (!focusedElement || !focusedElement.classList.contains('step-description')) {
            return; // Let thumbnail handler take care of it
        }
    }

    // Try to find active step first (focused textarea)
    let targetStep = document.querySelector('.project-step[data-active-step="true"]');

    // If no active step, use the last step
    if (!targetStep) {
        const allSteps = document.querySelectorAll('.project-step');
        targetStep = allSteps[allSteps.length - 1];
    }

    if (!targetStep) return;

    const items = e.clipboardData.items;
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            handleStepImageFile(file, targetStep);
            e.preventDefault();
            // No alert - visual feedback (preview) is enough
            break;
        }
    }
});

if (addStepBtn) addStepBtn.addEventListener('click', addStep);

const submitProjectBtn = document.getElementById('submitProjectBtn');
if (submitProjectBtn) {
    submitProjectBtn.addEventListener('click', async () => {
        if (!currentUser) return alert("Vui lòng đăng nhập!");

        const originalBtnText = submitProjectBtn.innerHTML;
        submitProjectBtn.innerHTML = `<i class="ri-loader-4-line spin-icon"></i> Đang tải ảnh lên...`;
        submitProjectBtn.disabled = true;

        try {
            const name = document.getElementById('projectName').value.trim();
            const desc = document.getElementById('projectDescription').value.trim();
            const diff = document.getElementById('projectDifficulty').value;
            const time = parseInt(document.getElementById('projectTime').value) || 15;
            const field = document.getElementById('projectField').value;
            const thumbFile = document.getElementById('projectThumbnailFile').files[0];

            if (currentSelectedMaterials.length === 0) throw new Error("Vui lòng thêm ít nhất 1 loại vật liệu chính!");
            if (!name) throw new Error("Thiếu tên dự án!");
            if (!thumbFile) throw new Error("Thiếu ảnh bìa!");

            // Xử lý Vật liệu
            const materialsAI = [];
            const materialsDisplay = [];

            currentSelectedMaterials.forEach(item => {
                materialsAI.push(item.key);
                materialsDisplay.push(`${item.qty} ${item.label}`);
            });
            const otherRaw = document.getElementById('projectMaterialsOther').value.trim();
            if (otherRaw) materialsDisplay.push(...otherRaw.split('\n').filter(l => l.trim()));

            // Upload Ảnh bìa
            const thumbUrl = await uploadImageToImgBB(thumbFile);
            if (!thumbUrl) throw new Error("Lỗi tải ảnh bìa. Kiểm tra mạng!");

            // Upload Ảnh các bước
            submitProjectBtn.innerHTML = `<i class="ri-loader-4-line spin-icon"></i> Đang tải ảnh các bước...`;
            const stepElements = stepsContainer.querySelectorAll('.project-step');
            const stepsData = [];

            for (let i = 0; i < stepElements.length; i++) {
                const el = stepElements[i];
                const fileInput = el.querySelector('.step-imageFile');
                const descVal = el.querySelector('.step-description').value;
                let stepImgUrl = "";

                if (fileInput.files.length > 0) {
                    stepImgUrl = await uploadImageToImgBB(fileInput.files[0]);
                }

                stepsData.push({
                    order: i + 1,
                    image: stepImgUrl,
                    text: descVal
                });
            }

            submitProjectBtn.innerHTML = `<i class="ri-upload-cloud-line"></i> Đang lưu bài viết...`;

            // --- CHECK ADMIN ---
            const isAdmin = ADMIN_EMAILS.includes(currentUser.email);

            // LƯU VÀO FIRESTORE (PROJECTS COLLECTION)
            await addDoc(collection(db, "projects"), {
                title: name,
                summary: desc,
                image_url: thumbUrl,
                difficulty: diff,
                time_minutes: time,
                field: field,

                materials: materialsAI,
                materials_display: materialsDisplay,
                steps: stepsData,

                // --- LOGIC PHÂN QUYỀN ---
                type: isAdmin ? "system" : "community", // Admin đăng thì coi là bài hệ thống
                status: "approved",
                is_verified: isAdmin, // Cờ Tích Xanh
                created_at: new Date().toISOString(),

                author_id: currentUser.uid,
                author_name: currentUser.displayName,
                author_avatar: currentUser.photoURL,

                likes: [],
                executions: 0
            });

            // Cộng điểm (+5 XP for creating project)
            const userRef = doc(db, "users", currentUser.uid);
            await updateDoc(userRef, { xp: increment(5) });

            alert(isAdmin ? "Đã đăng bài với quyền Admin (Tích xanh)! +5 XP" : "Đăng bài thành công! +5 XP");

            // RESET
            document.getElementById('projectName').value = "";
            document.getElementById('projectDescription').value = "";
            document.getElementById('projectMaterialsOther').value = "";
            document.getElementById('projectThumbnailFile').value = "";
            currentSelectedMaterials = [];
            renderSelectedMaterials();
            stepsContainer.innerHTML = "";
            addStep();
            window.switchTab('feed');

        } catch (e) {
            console.error(e);
            alert("Lỗi: " + e.message);
        } finally {
            submitProjectBtn.innerHTML = originalBtnText;
            submitProjectBtn.disabled = false;
        }
    });
}

// ============================================================
// 6. VIEW GUIDE & GLOBAL ACTIONS
// ============================================================

window.viewGuideDetails = (id) => {
    getDoc(doc(db, "projects", id)).then(snap => {
        if (!snap.exists()) return alert("Bài viết không tồn tại!");
        const data = snap.data();

        document.getElementById('g_heroImage').src = data.image_url;
        document.getElementById('g_title').innerText = data.title;
        document.getElementById('g_desc').innerText = data.summary;
        document.getElementById('g_time').innerText = data.time_minutes + " phút";
        document.getElementById('g_field').innerText = data.field || "Sáng tạo";
        document.getElementById('g_difficulty').innerText = data.difficulty;

        const matList = document.getElementById('g_materialList');
        matList.innerHTML = "";
        (data.materials_display || []).forEach(m => matList.innerHTML += `<li>${m}</li>`);

        const stepsContainer = document.getElementById('g_stepsContainer');
        stepsContainer.innerHTML = "";

        if (data.content_html) {
            stepsContainer.innerHTML = `<div style="width:100%;overflow:hidden;border-radius:12px;">${data.content_html}</div>`;
        }

        if (data.steps && data.steps.length > 0) {
            data.steps.forEach((step) => {
                stepsContainer.innerHTML += `
                    <div class="step-item">
                        <div class="step-number">${step.order}</div>
                        <div class="step-content">
                            <p>${step.text || step.description}</p>
                            ${step.image ? `<img src="${step.image}" class="step-img" loading="lazy">` : ''}
                        </div>
                    </div>`;
            });
        }

        document.getElementById('g_actionBtn').onclick = () => { window.closeGuide(); window.executeProject(id); };
        document.getElementById('guideOverlay').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    });
};

window.closeGuide = () => {
    document.getElementById('guideOverlay').classList.add('hidden');
    document.body.style.overflow = 'auto';
};

window.switchTab = (tab) => {
    // Check auth for protected tabs
    const protectedTabs = ['profile', 'create', 'quickPost', 'settings'];
    if (protectedTabs.includes(tab) && !window.requireAuth()) {
        return;
    }

    // Update desktop nav
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelector(`.nav-item[data-tab="${tab}"]`)?.classList.add('active');

    // Update mobile nav
    document.querySelectorAll('.mnav-btn').forEach(i => i.classList.remove('active'));
    document.querySelector(`.mnav-btn[data-tab="${tab}"]`)?.classList.add('active');

    // Update views
    Object.values(views).forEach(v => v.classList.add('hidden'));
    if (views[tab]) views[tab].classList.remove('hidden');

    // Special handling for different tabs
    if (tab === 'profile') loadProfile();
    if (tab === 'explore') loadExploreFeed('all');
    if (tab === 'settings') initSettings();
};

window.toggleLike = async (id, postType) => {
    if (!window.requireAuth()) return;

    // Determine which collection to use based on post type
    const collectionName = postType === 'quick_post' ? 'posts' : 'projects';
    const postRef = doc(db, collectionName, id);

    try {
        const postSnap = await getDoc(postRef);
        if (postSnap.exists()) {
            const likes = postSnap.data().likes || [];
            if (likes.includes(currentUser.uid)) {
                await updateDoc(postRef, { likes: arrayRemove(currentUser.uid) });
            } else {
                await updateDoc(postRef, { likes: arrayUnion(currentUser.uid) });
            }

            // Reload feed to show updated like count
            initDataListener();
        }
    } catch (error) {
        console.error('Error toggling like:', error);
        alert('Không thể like bài viết. Vui lòng thử lại.');
    }
};

window.executeProject = async (id) => {
    if (!window.requireAuth()) return;

    // Get user document to check if already completed
    const userRef = doc(db, "users", currentUser.uid);
    const userSnap = await getDoc(userRef);
    const userData = userSnap.data();
    const completedProjects = userData?.completedProjects || [];

    // Check if project already completed
    const alreadyCompleted = completedProjects.includes(id);

    if (confirm(alreadyCompleted ? "Xác nhận đã làm xong?" : "Xác nhận đã làm xong? (+3 XP)")) {
        await updateDoc(doc(db, "projects", id), { executions: increment(1) });

        // Only award XP if not completed before
        if (!alreadyCompleted) {
            await updateDoc(userRef, {
                xp: increment(3),
                completedProjects: arrayUnion(id)
            });
            alert("Tuyệt vời! +3 XP");
        } else {
            alert("Tuyệt vời! (Bạn đã hoàn thành dự án này rồi)");
        }
    }
};

// ============================================================
// 7. MOBILE SIDEBAR FUNCTIONS
// ============================================================

window.toggleMobileSidebar = (side) => {
    const overlay = document.getElementById('mobileSidebarOverlay');
    const leftSidebar = document.getElementById('mobileLeftSidebar');
    const rightSidebar = document.getElementById('mobileRightSidebar');

    overlay.classList.remove('hidden');

    if (side === 'left') {
        leftSidebar.classList.remove('hidden');
        rightSidebar.classList.add('hidden');
        // Sync user card to mobile
        if (currentUser) {
            const mobileUserCard = document.getElementById('mobileUserCard');
            const desktopUserCard = document.getElementById('leftUserCard');
            if (desktopUserCard && mobileUserCard) {
                mobileUserCard.innerHTML = desktopUserCard.innerHTML;
            }
        }
    } else if (side === 'right') {
        rightSidebar.classList.remove('hidden');
        leftSidebar.classList.add('hidden');

        // Sync leaderboard to mobile
        const mobileLeaderboard = document.getElementById('mobileLeaderboardList');
        const desktopLeaderboard = document.getElementById('leaderboardList');
        if (desktopLeaderboard && mobileLeaderboard) {
            mobileLeaderboard.innerHTML = desktopLeaderboard.innerHTML;
        }
    }

    // Prevent body scroll
    document.body.style.overflow = 'hidden';
};

window.closeMobileSidebars = () => {
    const overlay = document.getElementById('mobileSidebarOverlay');
    const leftSidebar = document.getElementById('mobileLeftSidebar');
    const rightSidebar = document.getElementById('mobileRightSidebar');

    overlay.classList.add('hidden');
    leftSidebar.classList.add('hidden');
    rightSidebar.classList.add('hidden');

    // Restore body scroll
    document.body.style.overflow = 'auto';
};

// ============================================================
// 8. AUTH GUARD & PROFILE (ĐÃ CHỈNH SỬA)
// ============================================================

onAuthStateChanged(auth, async (user) => {
    if (user) {
        // --- TRƯỜNG HỢP 1: ĐÃ ĐĂNG NHẬP ---
        currentUser = user;
        console.log("User logged in:", user.email);

        try {
            // Cập nhật thông tin User vào Firestore nếu chưa có
            const userRef = doc(db, "users", user.uid);
            const snap = await getDoc(userRef);

            if (!snap.exists()) {
                // Create new user document
                console.log("Creating new user document...");
                await setDoc(userRef, {
                    displayName: user.displayName || "User",
                    photoURL: user.photoURL || "",
                    email: user.email || "",
                    xp: 1, // +1 XP for first login
                    lastLoginDate: new Date().toDateString(),
                    completedProjects: [],
                    createdAt: Date.now()
                });
                console.log("User document created successfully");
            } else {
                // Check daily login XP
                const userData = snap.data();
                const today = new Date().toDateString();
                const lastLogin = userData.lastLoginDate;

                // Award +1 XP if it's a new day
                if (lastLogin !== today) {
                    await updateDoc(userRef, {
                        xp: increment(1),
                        lastLoginDate: today
                    });
                    console.log("Daily login bonus: +1 XP");
                }
            }

            // Cập nhật UI
            updateAuthUI(true);
            if (stepsContainer && stepsContainer.children.length === 0) addStep();

            // Load dữ liệu
            initMaterialSelector();
            initDataListener();

        } catch (error) {
            console.error("Error in auth state change:", error);
            // Don't sign out on error, just show error
            alert("Lỗi khi tải dữ liệu người dùng: " + error.message);
        }

    } else {
        // --- TRƯỜNG HỢP 2: CHƯA ĐĂNG NHẬP (GUEST MODE) ---
        currentUser = null;
        console.log("User not logged in - Guest mode (view only)");

        // Update UI for guest
        updateAuthUI(false);

        // Allow viewing feed (posts collection has public read)
        initDataListener();
    }
});

function updateAuthUI(loggedIn) {
    const authContainer = document.getElementById('authContainer');
    if (loggedIn && currentUser) {
        // User đã đăng nhập
        authContainer.innerHTML = `<div style="display:flex;gap:10px;align-items:center"><img src="${currentUser.photoURL}" style="width:35px;height:35px;border-radius:50%"><button id="logoutBtn" class="btn-action">Đăng xuất</button></div>`;
        document.getElementById('logoutBtn').onclick = () => {
            signOut(auth).then(() => {
                alert('Đã đăng xuất!');
                window.location.reload();
            });
        };
        document.getElementById('leftUserCard').classList.remove('hidden');
        document.getElementById('navQuickPost')?.classList.remove('hidden');
        document.getElementById('navCreateProject').classList.remove('hidden');
        document.getElementById('navProfile').classList.remove('hidden');

        // Show mobile nav buttons
        document.getElementById('mobileQuickPostBtn')?.classList.remove('hidden');
        document.getElementById('mobileProfileBtn')?.classList.remove('hidden');
        document.getElementById('mobileNavQuickPost')?.classList.remove('hidden');
        document.getElementById('mobileNavProfile')?.classList.remove('hidden');
        document.getElementById('mobileNavCreate')?.classList.remove('hidden');

        loadProfile();
    } else {
        // Guest mode - Hiển thị nút đăng nhập
        authContainer.innerHTML = `
            <button class="auth-btn" onclick="window.redirectToLogin()">
                <i class="ri-login-box-line"></i> Đăng nhập
            </button>
        `;

        // Ẩn các tính năng cần đăng nhập
        document.getElementById('leftUserCard')?.classList.add('hidden');
        document.getElementById('navQuickPost')?.classList.add('hidden');
        document.getElementById('navCreateProject')?.classList.add('hidden');
        document.getElementById('navProfile')?.classList.add('hidden');

        document.getElementById('mobileQuickPostBtn')?.classList.add('hidden');
        document.getElementById('mobileProfileBtn')?.classList.add('hidden');
        document.getElementById('mobileNavQuickPost')?.classList.add('hidden');
        document.getElementById('mobileNavProfile')?.classList.add('hidden');
        document.getElementById('mobileNavCreate')?.classList.add('hidden');
    }
}

// Helper function to redirect to login
window.redirectToLogin = () => {
    sessionStorage.setItem('redirectAfterLogin', window.location.href);
    window.location.href = "../login.html";
};

// Helper function to check auth before actions
window.requireAuth = (action) => {
    if (!currentUser) {
        if (confirm('Bạn cần đăng nhập để sử dụng tính năng này. Đăng nhập ngay?')) {
            window.redirectToLogin();
        }
        return false;
    }
    return true;
};

async function loadProfile() {
    if (!currentUser) return;
    const d = (await getDoc(doc(db, "users", currentUser.uid))).data();
    document.getElementById('myAvatar').src = document.getElementById('profileAvatar').src = d.photoURL;
    document.getElementById('myName').innerText = document.getElementById('profileName').innerText = d.displayName;
    document.getElementById('myLevel').innerText = Math.floor((d.xp || 0) / 100) + 1;
    document.getElementById('myPoints').innerText = `${d.xp || 0} XP`;
    document.getElementById('xpBar').style.width = `${(d.xp || 0) % 100}%`;
    if (d.coverPhotoURL) document.getElementById('profileCoverBg').style.backgroundImage = `url('${d.coverPhotoURL}')`;
    if (d.tagline) document.getElementById('profileTagline').innerText = d.tagline;

    // Lấy bài viết của user - FIX: Query cả projects và posts
    const projectsQuery = query(
        collection(db, "projects"),
        where("author_id", "==", currentUser.uid)
    );

    const postsQuery = query(
        collection(db, "posts"),
        where("author_id", "==", currentUser.uid)
    );

    // Fetch cả 2 collections
    try {
        const [projectsSnapshot, postsSnapshot] = await Promise.all([
            getDocs(projectsQuery),
            getDocs(postsQuery)
        ]);

        // Merge và đánh dấu loại
        const myPosts = [
            ...projectsSnapshot.docs.map(d => ({ id: d.id, ...d.data(), postType: 'project' })),
            ...postsSnapshot.docs.map(d => ({ id: d.id, ...d.data(), postType: 'quick_post' }))
        ];

        // Sort by created_at descending
        myPosts.sort((a, b) => {
            const timeA = a.created_at || 0;
            const timeB = b.created_at || 0;
            return timeB - timeA;
        });

        document.getElementById('statPosts').innerText = myPosts.length;
        document.getElementById('statLikes').innerText = myPosts.reduce((a, c) => a + (c.likes?.length || 0), 0);
        document.getElementById('statExecutions').innerText = myPosts.reduce((a, c) => a + (c.executions || 0), 0);

        const list = document.getElementById('myPostList');
        if (list) {
            list.innerHTML = "";

            if (myPosts.length === 0) {
                list.innerHTML = `
                    <div class="empty-projects-state">
                        <i class="ri-folder-open-line"></i>
                        <p>Bạn chưa có dự án nào</p>
                        <button class="auth-btn" onclick="window.switchTab('create')" style="margin-top:var(--s4)">
                            <i class="ri-add-circle-line"></i> Tạo dự án đầu tiên
                        </button>
                    </div>
                `;
                return;
            }

            myPosts.forEach(p => {
                const date = p.created_at ? new Date(p.created_at).toLocaleDateString('vi-VN') : "--";
                const likes = p.likes?.length || 0;
                const executions = p.executions || 0;

                // Quick posts don't have difficulty/time
                const isQuickPost = p.postType === 'quick_post' || p.type === 'quick_post';
                const difficulty = p.difficulty || "Trung bình";
                const time = p.time_minutes || 30;

                // Difficulty badge color
                let difficultyClass = 'difficulty-medium';
                if (difficulty === 'Dễ') difficultyClass = 'difficulty-easy';
                else if (difficulty === 'Khó') difficultyClass = 'difficulty-hard';

                // Render based on post type
                if (isQuickPost) {
                    // Quick post card (simpler layout)
                    list.innerHTML += `
                        <div class="my-project-card">
                            <div class="my-project-thumbnail" style="background-image: url('${p.image_url || 'https://via.placeholder.com/400x250?text=No+Image'}')">
                                <div class="project-badge" style="background: var(--primary)">Chia sẻ</div>
                            </div>
                            <div class="my-project-content">
                                <h4 class="my-project-title">${p.title || 'Bài chia sẻ'}</h4>
                                <p class="my-project-desc">${p.summary || 'Không có mô tả'}</p>
                                
                                <div class="my-project-meta">
                                    <span><i class="ri-calendar-line"></i> ${date}</span>
                                </div>
                                
                                <div class="my-project-stats">
                                    <div class="project-stat-item">
                                        <i class="ri-heart-3-fill"></i>
                                        <span>${likes}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                } else {
                    // Project card (full layout)
                    list.innerHTML += `
                        <div class="my-project-card">
                            <div class="my-project-thumbnail" style="background-image: url('${p.image_url || 'https://via.placeholder.com/400x250?text=No+Image'}')">
                                <div class="project-badge ${difficultyClass}">${difficulty}</div>
                            </div>
                            <div class="my-project-content">
                                <h4 class="my-project-title">${p.title}</h4>
                                <p class="my-project-desc">${p.summary || 'Không có mô tả'}</p>
                                
                                <div class="my-project-meta">
                                    <span><i class="ri-time-line"></i> ${time} phút</span>
                                    <span><i class="ri-calendar-line"></i> ${date}</span>
                                </div>
                                
                                <div class="my-project-stats">
                                    <div class="project-stat-item">
                                        <i class="ri-heart-3-fill"></i>
                                        <span>${likes}</span>
                                    </div>
                                    <div class="project-stat-item">
                                        <i class="ri-checkbox-circle-fill"></i>
                                        <span>${executions}</span>
                                    </div>
                                </div>
                                
                                <div class="my-project-actions">
                                    <button class="btn-action" onclick="window.viewGuideDetails('${p.id}')">
                                        <i class="ri-eye-line"></i> Xem
                                    </button>
                                    <button class="btn-action" style="color:var(--primary)">
                                        <i class="ri-share-line"></i> Chia sẻ
                                    </button>
                                </div>
                            </div>
                        </div>
                    `;
                }
            });
        }
    } catch (error) {
        console.error('Error loading profile posts:', error);
        const list = document.getElementById('myPostList');
        if (list) {
            list.innerHTML = `
                <div style="text-align:center;padding:40px;color:#e74c3c">
                    <i class="ri-error-warning-line" style="font-size:3rem;margin-bottom:10px"></i>
                    <p>Lỗi khi tải bài viết: ${error.message}</p>
                </div>
            `;
        }
    }
}

window.openEditProfile = () => {
    // Pre-fill current values
    if (currentUser) {
        getDoc(doc(db, "users", currentUser.uid)).then(snap => {
            const data = snap.data();
            document.getElementById('editName').value = data.displayName || '';
            document.getElementById('editTagline').value = data.tagline || '';
        });
    }
    document.getElementById('editProfileModal').classList.remove('hidden');
};

window.closeEditModal = () => document.getElementById('editProfileModal').classList.add('hidden');

window.saveProfile = async () => {
    const newName = document.getElementById('editName').value.trim();
    const newTagline = document.getElementById('editTagline').value.trim();

    if (!newName) {
        alert('Vui lòng nhập tên hiển thị!');
        return;
    }

    try {
        await updateDoc(doc(db, "users", currentUser.uid), {
            displayName: newName,
            tagline: newTagline
        });

        alert('Đã cập nhật hồ sơ thành công! ✨');
        window.closeEditModal();
        loadProfile();
    } catch (error) {
        console.error('Error updating profile:', error);
        alert('Lỗi: ' + error.message);
    }
};

// Upload Cover Photo
window.uploadCoverPhoto = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
        alert('Vui lòng chọn file ảnh!');
        return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
        alert('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.');
        return;
    }

    // Show loading state
    const coverDiv = document.getElementById('profileCoverBg');
    const originalBg = coverDiv.style.backgroundImage;
    coverDiv.style.opacity = '0.6';
    coverDiv.style.pointerEvents = 'none';

    // Create loading overlay
    const loadingOverlay = document.createElement('div');
    loadingOverlay.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.5);color:white;font-size:1.2rem;font-weight:600;z-index:10';
    loadingOverlay.innerHTML = '<i class="ri-loader-4-line spin-icon" style="margin-right:10px"></i> Đang tải ảnh lên...';
    coverDiv.appendChild(loadingOverlay);

    try {
        // Upload to ImgBB
        const imageUrl = await uploadImageToImgBB(file);

        if (!imageUrl) {
            throw new Error('Không thể tải ảnh lên. Vui lòng thử lại.');
        }

        // Update Firebase
        await updateDoc(doc(db, "users", currentUser.uid), {
            coverPhotoURL: imageUrl
        });

        // Update UI
        coverDiv.style.backgroundImage = `url('${imageUrl}')`;
        coverDiv.style.backgroundSize = 'cover';
        coverDiv.style.backgroundPosition = 'center';

        alert('Đã cập nhật ảnh bìa thành công! ✨');

    } catch (error) {
        console.error('Error uploading cover photo:', error);
        alert('Lỗi: ' + error.message);
        coverDiv.style.backgroundImage = originalBg;
    } finally {
        // Remove loading state
        coverDiv.style.opacity = '1';
        coverDiv.style.pointerEvents = 'auto';
        coverDiv.removeChild(loadingOverlay);

        // Reset file input
        event.target.value = '';
    }
};

// Leaderboard - fetch without orderBy and sort in JavaScript
onSnapshot(query(collection(db, "users"), limit(20)), (snap) => {
    const lb = document.getElementById('leaderboardList');
    if (lb && !snap.empty) {
        // Get all users and sort by XP in JavaScript
        const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        users.sort((a, b) => (b.xp || 0) - (a.xp || 0));

        // Display top 5
        lb.innerHTML = "";
        users.slice(0, 5).forEach((u, index) => {
            const r = index + 1;
            lb.innerHTML += `<div class="leaderboard-item"><div class="rank-badge rank-${r}">${r}</div><img src="${u.photoURL}" class="user-avatar-lb"><span style="flex-grow:1;font-weight:700;font-size:0.9rem">${u.displayName}</span><span style="font-weight:800;color:var(--primary);font-size:0.85rem">${u.xp} XP</span></div>`;
        });
    }
});

// ============================================================
// 9. AUTO-HIDE MOBILE NAVIGATION ON SCROLL
// ============================================================

let lastScrollTop = 0;
let scrollTimeout;
const mobileNav = document.querySelector('.mobile-bottom-nav');

window.addEventListener('scroll', () => {
    // Only run on mobile
    if (window.innerWidth > 768) return;

    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

    // Clear previous timeout
    clearTimeout(scrollTimeout);

    // Hide nav when scrolling down, show when scrolling up
    if (scrollTop > lastScrollTop && scrollTop > 100) {
        // Scrolling down
        mobileNav?.classList.add('nav-hidden');
    } else {
        // Scrolling up
        mobileNav?.classList.remove('nav-hidden');
    }

    lastScrollTop = scrollTop <= 0 ? 0 : scrollTop;

    // Show nav again after user stops scrolling for 1 second
    scrollTimeout = setTimeout(() => {
        mobileNav?.classList.remove('nav-hidden');
    }, 1000);
}, { passive: true });

// ============================================================
// 10. HANDLE INCOMING DATA FROM DETECT MODULE
// ============================================================

// Check if coming from detect with completion data
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const action = urlParams.get('action');

    if (action === 'share') {
        // Check for completion data in sessionStorage
        const completedProjectData = sessionStorage.getItem('completedProject');

        if (completedProjectData) {
            try {
                const data = JSON.parse(completedProjectData);

                // Pre-fill caption with completion message
                const caption = `🎉 Tôi vừa hoàn thành dự án "${data.projectName}"! Cảm ơn AI4Green đã giúp tôi tái chế sáng tạo! 🌱`;

                // Switch to quick post tab if user is logged in
                if (currentUser) {
                    setTimeout(() => {
                        window.switchTab('quickPost');
                        document.getElementById('quickPostCaption').value = caption;

                        // Auto-select relevant tags
                        const tagsToSelect = ['Tái chế', 'Sáng tạo'];
                        document.querySelectorAll('.tag-btn').forEach(btn => {
                            const btnText = btn.textContent.trim();
                            if (tagsToSelect.some(tag => btnText.includes(tag))) {
                                btn.classList.add('active');
                                const tag = tagsToSelect.find(t => btnText.includes(t));
                                if (tag && !quickPostSelectedTags.includes(tag)) {
                                    quickPostSelectedTags.push(tag);
                                }
                            }
                        });
                    }, 500);
                }

                // Clear the data after using it
                sessionStorage.removeItem('completedProject');

                // Clean up URL
                window.history.replaceState({}, document.title, window.location.pathname);

            } catch (e) {
                console.error('Error parsing completion data:', e);
            }
        }
    }

    // ============================================================
    // ENHANCED THUMBNAIL UPLOAD (Paste + Drag & Drop)
    // ============================================================
    const thumbnailDropZone = document.getElementById('thumbnailDropZone');
    const thumbnailFileInput = document.getElementById('projectThumbnailFile');
    const thumbnailPreview = document.getElementById('thumbnailPreview');
    const removeThumbnailBtn = document.getElementById('removeThumbnailBtn');

    if (thumbnailDropZone && thumbnailFileInput) {
        // Click to select file
        thumbnailDropZone.addEventListener('click', (e) => {
            if (e.target !== removeThumbnailBtn && !e.target.closest('.remove-thumbnail-btn')) {
                thumbnailFileInput.click();
            }
        });

        // File input change
        thumbnailFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                displayThumbnailPreview(file);
            }
        });

        // Drag over
        thumbnailDropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            thumbnailDropZone.classList.add('drag-over');
        });

        // Drag leave
        thumbnailDropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            thumbnailDropZone.classList.remove('drag-over');
        });

        // Drop
        thumbnailDropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            thumbnailDropZone.classList.remove('drag-over');

            const files = e.dataTransfer.files;
            if (files.length > 0 && files[0].type.startsWith('image/')) {
                // Create a new FileList-like object
                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(files[0]);
                thumbnailFileInput.files = dataTransfer.files;

                displayThumbnailPreview(files[0]);
            } else {
                alert('Vui lòng chọn file ảnh (JPG, PNG, GIF, etc.)');
            }
        });

        // Paste from clipboard (Ctrl+V) - ONLY for thumbnail
        document.addEventListener('paste', (e) => {
            // Only handle paste when in create project view
            const createView = document.getElementById('createProjectView');
            if (!createView || createView.classList.contains('hidden')) return;

            // Only handle if focused element is in the basic info section (not in steps section)
            const basicInfoSection = document.querySelector('.form-section');
            const stepsSection = document.getElementById('projectStepsContainer');
            const focusedElement = document.activeElement;

            // If focused in steps section, don't handle thumbnail paste
            if (stepsSection && stepsSection.contains(focusedElement)) {
                return;
            }

            // If focused in a step textarea, don't handle thumbnail paste
            if (focusedElement && focusedElement.classList.contains('step-description')) {
                return;
            }

            const items = e.clipboardData.items;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf('image') !== -1) {
                    e.preventDefault();
                    const blob = items[i].getAsFile();

                    // Create a new FileList-like object
                    const dataTransfer = new DataTransfer();
                    dataTransfer.items.add(blob);
                    thumbnailFileInput.files = dataTransfer.files;

                    displayThumbnailPreview(blob);
                    // No alert - visual feedback is enough
                    break;
                }
            }
        });

        // Remove thumbnail
        if (removeThumbnailBtn) {
            removeThumbnailBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                clearThumbnailPreview();
            });
        }
    }

    function displayThumbnailPreview(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            thumbnailPreview.src = e.target.result;
            thumbnailPreview.classList.remove('hidden');
            removeThumbnailBtn.classList.remove('hidden');

            // Hide the drop content
            const dropContent = thumbnailDropZone.querySelector('.thumbnail-drop-content');
            if (dropContent) dropContent.style.display = 'none';
        };
        reader.readAsDataURL(file);
    }

    function clearThumbnailPreview() {
        thumbnailPreview.src = '';
        thumbnailPreview.classList.add('hidden');
        removeThumbnailBtn.classList.add('hidden');
        thumbnailFileInput.value = '';

        // Show the drop content again
        const dropContent = thumbnailDropZone.querySelector('.thumbnail-drop-content');
        if (dropContent) dropContent.style.display = 'block';
    }
});