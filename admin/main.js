/* ========================================
   ADMIN DASHBOARD - COMPLETE FUNCTIONALITY
   ======================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/9.0.0/firebase-auth.js';
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, orderBy, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/9.0.0/firebase-firestore.js';

// ============================================================
// FIREBASE CONFIGURATION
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

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// ============================================================
// CONSTANTS
// ============================================================

const ADMIN_EMAILS = ['doducquyetlop5a@gmail.com'];
const IMGBB_API_KEY = '4e77835b8b89c436c2a1570bde759294';

const STANDARD_MATERIALS = [
    { key: "plastic_bottle", label: "Chai nhựa" },
    { key: "aluminum_can", label: "Lon nhôm" },
    { key: "cardboard", label: "Bìa cứng (Carton)" },
    { key: "paper_box", label: "Hộp giấy" },
    { key: "plastic_bag", label: "Túi nilon" },
    { key: "plastic_bottle_cap", label: "Nắp chai nhựa" },
    { key: "plastic_cup", label: "Ly nhựa" },
    { key: "yogurt_cup", label: "Cốc sữa chua" },
    { key: "paper_cup", label: "Cốc giấy" },
    { key: "paper_bag", label: "Túi giấy" },
    { key: "tetra_pak", label: "Hộp sữa (Tetra Pak)" },
    { key: "noodle_wrapper", label: "Vỏ mì gói" },
    { key: "paper", label: "Giấy (Báo, vụn)" }
];

// ============================================================
// GLOBAL STATE
// ============================================================

let currentUser = null;
let currentSelectedMaterials = [];
let thumbnailFile = null;
let stepImages = {};

// ============================================================
// DOM HELPERS
// ============================================================

const $ = (id) => document.getElementById(id);

// ============================================================
// AUTHENTICATION
// ============================================================

onAuthStateChanged(auth, (user) => {
    if (user && ADMIN_EMAILS.includes(user.email)) {
        currentUser = user;
        showDashboard();
        loadDashboard();
    } else if (user) {
        // Don't sign out - just redirect to prevent logout cascade on other pages
        currentUser = null;
        showToast('Bạn không có quyền truy cập admin!', 'error');
        // Redirect to home page instead of signing out
        setTimeout(() => {
            window.location.href = '../index.html';
        }, 1500);
    } else {
        currentUser = null;
        showLogin();
    }
});

// Google Sign-In
$('googleSignInBtn').addEventListener('click', async () => {
    try {
        $('googleSignInBtn').disabled = true;
        $('googleSignInBtn').innerHTML = '<i class="ri-loader-4-line"></i> Đang đăng nhập...';

        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;

        if (!ADMIN_EMAILS.includes(user.email)) {
            await signOut(auth);
            showToast('Email này không có quyền admin!', 'error');
            $('googleSignInBtn').disabled = false;
            $('googleSignInBtn').innerHTML = `
                <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                    <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
                    <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
                    <path fill="#FBBC05" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707 0-.593.102-1.17.282-1.709V4.958H.957C.347 6.173 0 7.548 0 9c0 1.452.348 2.827.957 4.042l3.007-2.335z"/>
                    <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
                </svg>
                Đăng nhập với Google
            `;
            return;
        }

        showToast('Đăng nhập thành công!', 'success');

    } catch (error) {
        console.error('Login error:', error);
        showToast('Lỗi đăng nhập: ' + error.message, 'error');
        $('googleSignInBtn').disabled = false;
        $('googleSignInBtn').innerHTML = `
            <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
                <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
                <path fill="#FBBC05" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707 0-.593.102-1.17.282-1.709V4.958H.957C.347 6.173 0 7.548 0 9c0 1.452.348 2.827.957 4.042l3.007-2.335z"/>
                <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
            </svg>
            Đăng nhập với Google
        `;
    }
});

// Logout
$('logoutBtn').addEventListener('click', async () => {
    try {
        await signOut(auth);
        showToast('Đã đăng xuất', 'success');
    } catch (error) {
        console.error('Logout error:', error);
        showToast('Lỗi đăng xuất', 'error');
    }
});

function showLogin() {
    $('loginScreen').classList.remove('hidden');
    $('adminDashboard').classList.add('hidden');
}

function showDashboard() {
    $('loginScreen').classList.add('hidden');
    $('adminDashboard').classList.remove('hidden');

    // Show menu toggle on mobile
    const menuToggle = $('menuToggle');
    if (menuToggle) {
        menuToggle.classList.remove('hidden');
    }

    if (currentUser) {
        $('adminName').textContent = currentUser.displayName || currentUser.email;
        $('adminEmail').textContent = currentUser.email;
    }
}

// ============================================================
// NAVIGATION
// ============================================================

const navItems = document.querySelectorAll('.nav-item');
const sections = document.querySelectorAll('.content-section');

navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const sectionId = item.dataset.section;

        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');

        sections.forEach(section => section.classList.remove('active'));
        $(`section-${sectionId}`).classList.add('active');

        const titles = {
            'overview': 'Tổng quan',
            'users': 'Quản lý người dùng',
            'projects': 'Quản lý dự án',
            'posts': 'Quản lý bài viết',
            'add-project': 'Thêm dự án hệ thống'
        };
        $('sectionTitle').textContent = titles[sectionId];

        if (sectionId === 'users') loadUsers();
        if (sectionId === 'projects') loadProjects();
        if (sectionId === 'posts') loadPosts();
    });
});

// Refresh button
$('refreshBtn').addEventListener('click', () => {
    const activeSection = document.querySelector('.nav-item.active').dataset.section;
    if (activeSection === 'overview') loadDashboard();
    if (activeSection === 'users') loadUsers();
    if (activeSection === 'projects') loadProjects();
    if (activeSection === 'posts') loadPosts();
    showToast('Đã làm mới dữ liệu', 'success');
});

// ============================================================
// DASHBOARD
// ============================================================

async function loadDashboard() {
    try {
        await Promise.all([loadStats(), loadRecentActivity()]);
    } catch (error) {
        console.error('Error loading dashboard:', error);
        showToast('Lỗi khi tải dữ liệu', 'error');
    }
}

async function loadStats() {
    try {
        const usersSnapshot = await getDocs(collection(db, 'users'));
        $('totalUsers').textContent = usersSnapshot.size;

        const projectsSnapshot = await getDocs(collection(db, 'projects'));
        $('totalProjects').textContent = projectsSnapshot.size;

        const postsSnapshot = await getDocs(collection(db, 'posts'));
        $('totalPosts').textContent = postsSnapshot.size;

        let pendingCount = 0;
        projectsSnapshot.forEach(doc => {
            if (doc.data().status === 'pending') pendingCount++;
        });
        postsSnapshot.forEach(doc => {
            if (doc.data().status === 'pending') pendingCount++;
        });
        $('totalPending').textContent = pendingCount;

    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

async function loadRecentActivity() {
    const container = $('recentActivity');
    container.innerHTML = '<p style="color: #6b7280; text-align: center; padding: 2rem;">Đang tải...</p>';

    try {
        const activities = [];

        const projectsQuery = query(
            collection(db, 'projects'),
            orderBy('created_at', 'desc'),
            limit(5)
        );
        const projectsSnapshot = await getDocs(projectsQuery);
        projectsSnapshot.forEach(doc => {
            const data = doc.data();
            activities.push({
                type: 'project',
                text: `Dự án mới: ${data.title}`,
                time: data.created_at
            });
        });

        const postsQuery = query(
            collection(db, 'posts'),
            orderBy('created_at', 'desc'),
            limit(5)
        );
        const postsSnapshot = await getDocs(postsQuery);
        postsSnapshot.forEach(doc => {
            const data = doc.data();
            activities.push({
                type: 'post',
                text: `Bài viết mới: ${data.title}`,
                time: data.created_at
            });
        });

        activities.sort((a, b) => {
            const timeA = a.time?.seconds || 0;
            const timeB = b.time?.seconds || 0;
            return timeB - timeA;
        });

        if (activities.length === 0) {
            container.innerHTML = '<p style="color: #6b7280; text-align: center; padding: 2rem;">Chưa có hoạt động nào</p>';
            return;
        }

        container.innerHTML = activities.slice(0, 10).map(activity => `
            <div class="activity-item">
                <div class="activity-icon">
                    <i class="${activity.type === 'project' ? 'ri-recycle-line' : 'ri-article-line'}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">${activity.text}</div>
                    <div class="activity-time">${formatTime(activity.time)}</div>
                </div>
            </div>
        `).join('');

    } catch (error) {
        console.error('Error loading activity:', error);
        container.innerHTML = '<p style="color: #ef4444; text-align: center; padding: 2rem;">Lỗi khi tải hoạt động</p>';
    }
}

// ============================================================
// USER MANAGEMENT
// ============================================================

async function loadUsers() {
    const tbody = $('usersTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const usersSnapshot = await getDocs(collection(db, 'users'));
        const users = [];

        usersSnapshot.forEach(doc => {
            users.push({ id: doc.id, ...doc.data() });
        });

        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có người dùng nào</td></tr>';
            return;
        }

        tbody.innerHTML = users.map(user => `
            <tr>
                <td><strong>${user.displayName || 'Chưa đặt tên'}</strong></td>
                <td>${user.email}</td>
                <td>${formatDate(user.createdAt)}</td>
                <td>${user.projectCount || 0}</td>
                <td>
                    <span class="status-badge active">
                        <i class="ri-checkbox-circle-fill"></i>
                        Hoạt động
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" onclick="viewUser('${user.id}')" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        <button class="btn-icon delete" onclick="deleteUser('${user.id}')" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading users:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

window.viewUser = async (userId) => {
    showToast('Chức năng xem chi tiết đang phát triển', 'info');
};

window.deleteUser = async (userId) => {
    if (!confirm('Bạn có chắc muốn xóa người dùng này?')) return;

    try {
        await deleteDoc(doc(db, 'users', userId));
        showToast('Đã xóa người dùng', 'success');
        loadUsers();
        loadStats();
    } catch (error) {
        console.error('Error deleting user:', error);
        showToast('Lỗi khi xóa người dùng', 'error');
    }
};

// Search users
$('searchUsers').addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const rows = document.querySelectorAll('#usersTableBody tr');
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    });
});

// ============================================================
// PROJECT MANAGEMENT
// ============================================================

async function loadProjects() {
    const tbody = $('projectsTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const projectsSnapshot = await getDocs(collection(db, 'projects'));
        const projects = [];

        projectsSnapshot.forEach(doc => {
            projects.push({ id: doc.id, ...doc.data() });
        });

        projects.sort((a, b) => {
            const timeA = a.created_at?.seconds || 0;
            const timeB = b.created_at?.seconds || 0;
            return timeB - timeA;
        });

        if (projects.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có dự án nào</td></tr>';
            return;
        }

        tbody.innerHTML = projects.map(project => `
            <tr>
                <td><strong>${project.title || 'Không có tiêu đề'}</strong></td>
                <td>${project.author_name || 'Hệ thống'}</td>
                <td>
                    <span class="status-badge ${project.type === 'system' ? 'approved' : 'pending'}">
                        ${project.type === 'system' ? 'Hệ thống' : 'Cộng đồng'}
                    </span>
                </td>
                <td>${formatDate(project.created_at)}</td>
                <td>
                    <span class="status-badge ${project.status || 'pending'}">
                        <i class="ri-${project.status === 'approved' ? 'checkbox-circle' : project.status === 'rejected' ? 'close-circle' : 'time'}-fill"></i>
                        ${getStatusText(project.status)}
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" onclick="viewProject('${project.id}')" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        ${project.status !== 'approved' ? `
                            <button class="btn-icon approve" onclick="approveProject('${project.id}')" title="Duyệt">
                                <i class="ri-check-line"></i>
                            </button>
                        ` : ''}
                        ${project.status !== 'rejected' ? `
                            <button class="btn-icon reject" onclick="rejectProject('${project.id}')" title="Từ chối">
                                <i class="ri-close-line"></i>
                            </button>
                        ` : ''}
                        <button class="btn-icon delete" onclick="deleteProject('${project.id}')" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading projects:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

window.viewProject = async (projectId) => {
    showToast('Chức năng xem chi tiết đang phát triển', 'info');
};

window.approveProject = async (projectId) => {
    try {
        await updateDoc(doc(db, 'projects', projectId), {
            status: 'approved',
            approved_at: serverTimestamp(),
            approved_by: currentUser?.email || 'admin'
        });
        showToast('Đã duyệt dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error approving project:', error);
        showToast('Lỗi khi duyệt dự án', 'error');
    }
};

window.rejectProject = async (projectId) => {
    const reason = prompt('Lý do từ chối (tùy chọn):');
    try {
        await updateDoc(doc(db, 'projects', projectId), {
            status: 'rejected',
            rejected_at: serverTimestamp(),
            rejected_by: currentUser?.email || 'admin',
            reject_reason: reason || ''
        });
        showToast('Đã từ chối dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error rejecting project:', error);
        showToast('Lỗi khi từ chối dự án', 'error');
    }
};

window.deleteProject = async (projectId) => {
    if (!confirm('Bạn có chắc muốn xóa dự án này?')) return;

    try {
        await deleteDoc(doc(db, 'projects', projectId));
        showToast('Đã xóa dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error deleting project:', error);
        showToast('Lỗi khi xóa dự án', 'error');
    }
};

// Search projects
$('searchProjects').addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const rows = document.querySelectorAll('#projectsTableBody tr');
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    });
});

// Filter projects
$('filterProjectStatus').addEventListener('change', (e) => {
    const status = e.target.value;
    const rows = document.querySelectorAll('#projectsTableBody tr');
    rows.forEach(row => {
        if (status === 'all') {
            row.style.display = '';
        } else {
            const statusBadge = row.querySelector('.status-badge:last-of-type');
            const rowStatus = statusBadge?.textContent.trim().toLowerCase();
            const matchStatus = status === 'approved' ? 'đã duyệt' : status === 'pending' ? 'chờ duyệt' : 'từ chối';
            row.style.display = rowStatus?.includes(matchStatus) ? '' : 'none';
        }
    });
});

// ============================================================
// POST MANAGEMENT
// ============================================================

async function loadPosts() {
    const tbody = $('postsTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const postsSnapshot = await getDocs(collection(db, 'posts'));
        const posts = [];

        postsSnapshot.forEach(doc => {
            posts.push({ id: doc.id, ...doc.data() });
        });

        posts.sort((a, b) => {
            const timeA = a.created_at?.seconds || 0;
            const timeB = b.created_at?.seconds || 0;
            return timeB - timeA;
        });

        if (posts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có bài viết nào</td></tr>';
            return;
        }

        tbody.innerHTML = posts.map(post => `
            <tr>
                <td><strong>${post.title || 'Không có tiêu đề'}</strong></td>
                <td>${post.author_name || 'Ẩn danh'}</td>
                <td>${formatDate(post.created_at)}</td>
                <td>${post.likes || 0}</td>
                <td>
                    <span class="status-badge ${post.status || 'pending'}">
                        <i class="ri-${post.status === 'approved' ? 'checkbox-circle' : post.status === 'rejected' ? 'close-circle' : 'time'}-fill"></i>
                        ${getStatusText(post.status)}
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" onclick="viewPost('${post.id}')" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        ${post.status !== 'approved' ? `
                            <button class="btn-icon approve" onclick="approvePost('${post.id}')" title="Duyệt">
                                <i class="ri-check-line"></i>
                            </button>
                        ` : ''}
                        ${post.status !== 'rejected' ? `
                            <button class="btn-icon reject" onclick="rejectPost('${post.id}')" title="Từ chối">
                                <i class="ri-close-line"></i>
                            </button>
                        ` : ''}
                        <button class="btn-icon delete" onclick="deletePost('${post.id}')" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading posts:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

window.viewPost = async (postId) => {
    showToast('Chức năng xem chi tiết đang phát triển', 'info');
};

window.approvePost = async (postId) => {
    try {
        await updateDoc(doc(db, 'posts', postId), {
            status: 'approved',
            approved_at: serverTimestamp(),
            approved_by: currentUser?.email || 'admin'
        });
        showToast('Đã duyệt bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error approving post:', error);
        showToast('Lỗi khi duyệt bài viết', 'error');
    }
};

window.rejectPost = async (postId) => {
    const reason = prompt('Lý do từ chối (tùy chọn):');
    try {
        await updateDoc(doc(db, 'posts', postId), {
            status: 'rejected',
            rejected_at: serverTimestamp(),
            rejected_by: currentUser?.email || 'admin',
            reject_reason: reason || ''
        });
        showToast('Đã từ chối bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error rejecting post:', error);
        showToast('Lỗi khi từ chối bài viết', 'error');
    }
};

window.deletePost = async (postId) => {
    if (!confirm('Bạn có chắc muốn xóa bài viết này?')) return;

    try {
        await deleteDoc(doc(db, 'posts', postId));
        showToast('Đã xóa bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error deleting post:', error);
        showToast('Lỗi khi xóa bài viết', 'error');
    }
};

// Search posts
$('searchPosts').addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const rows = document.querySelectorAll('#postsTableBody tr');
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    });
});

// Filter posts
$('filterPostStatus').addEventListener('change', (e) => {
    const status = e.target.value;
    const rows = document.querySelectorAll('#postsTableBody tr');
    rows.forEach(row => {
        if (status === 'all') {
            row.style.display = '';
        } else {
            const statusBadge = row.querySelector('.status-badge');
            const rowStatus = statusBadge?.textContent.trim().toLowerCase();
            const matchStatus = status === 'approved' ? 'đã duyệt' : status === 'pending' ? 'chờ duyệt' : 'từ chối';
            row.style.display = rowStatus?.includes(matchStatus) ? '' : 'none';
        }
    });
});

// ============================================================
// ADD SYSTEM PROJECT
// ============================================================

// Initialize material selector
function initMaterialSelector() {
    const select = $('materialSelect');
    select.innerHTML = '';
    STANDARD_MATERIALS.forEach(mat => {
        const option = document.createElement('option');
        option.value = mat.key;
        option.textContent = mat.label;
        select.appendChild(option);
    });
}

$('btnAddMaterial').addEventListener('click', () => {
    const select = $('materialSelect');
    const key = select.value;
    const label = select.options[select.selectedIndex].text;
    const qty = parseInt($('materialQty').value);

    if (qty <= 0 || isNaN(qty)) {
        showToast('Số lượng phải lớn hơn 0', 'error');
        return;
    }

    const existingIndex = currentSelectedMaterials.findIndex(m => m.key === key);
    if (existingIndex >= 0) {
        currentSelectedMaterials[existingIndex].qty += qty;
    } else {
        currentSelectedMaterials.push({ key, label, qty });
    }
    $('materialQty').value = 1;
    renderSelectedMaterials();
});

function renderSelectedMaterials() {
    const container = $('selectedMaterialsList');
    container.innerHTML = '';

    if (currentSelectedMaterials.length === 0) {
        container.innerHTML = '<p class="empty-note">Chưa có vật liệu nào</p>';
        return;
    }

    currentSelectedMaterials.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'material-item';
        div.innerHTML = `
            <div><strong>${item.label}</strong> <span style="color: #0ea5e9;">x${item.qty}</span></div>
            <button onclick="removeMaterial(${index})"><i class="ri-delete-bin-line"></i></button>
        `;
        container.appendChild(div);
    });
}

window.removeMaterial = (index) => {
    currentSelectedMaterials.splice(index, 1);
    renderSelectedMaterials();
};

// Thumbnail upload
function initThumbnailUpload() {
    const dropZone = $('thumbnailDropZone');
    const fileInput = $('projectThumbnailFile');
    const preview = $('thumbnailPreview');
    const removeBtn = $('removeThumbnailBtn');

    dropZone.addEventListener('click', (e) => {
        if (e.target === removeBtn || removeBtn.contains(e.target)) return;
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleThumbnailFile(file);
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '#0ea5e9';
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.style.borderColor = '';
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '';
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleThumbnailFile(file);
        }
    });

    document.addEventListener('paste', (e) => {
        const activeSection = document.querySelector('.content-section.active');
        if (activeSection && activeSection.id === 'section-add-project') {
            const items = e.clipboardData.items;
            for (let item of items) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    handleThumbnailFile(file);
                    e.preventDefault();
                    break;
                }
            }
        }
    });

    removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        thumbnailFile = null;
        preview.classList.add('hidden');
        removeBtn.classList.add('hidden');
        dropZone.querySelector('.upload-content').style.display = 'block';
        fileInput.value = '';
    });
}

function handleThumbnailFile(file) {
    if (!file.type.startsWith('image/')) {
        showToast('Vui lòng chọn file ảnh!', 'error');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.', 'error');
        return;
    }

    thumbnailFile = file;

    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = $('thumbnailPreview');
        const removeBtn = $('removeThumbnailBtn');
        const dropZone = $('thumbnailDropZone');

        preview.src = e.target.result;
        preview.classList.remove('hidden');
        removeBtn.classList.remove('hidden');
        dropZone.querySelector('.upload-content').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

// Paste event for thumbnail and step images
document.addEventListener('paste', (e) => {
    const activeSection = document.querySelector('.content-section.active');
    if (!activeSection || activeSection.id !== 'section-add-project') return;

    const items = e.clipboardData.items;
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            const file = item.getAsFile();

            // Check if we're focused on a step textarea
            const activeElement = document.activeElement;
            if (activeElement && activeElement.tagName === 'TEXTAREA') {
                // Find which step this textarea belongs to
                const stepSection = activeElement.closest('.form-section[data-step]');
                if (stepSection) {
                    const stepNum = parseInt(stepSection.dataset.step);
                    handleStepFile(file, stepNum);
                    e.preventDefault();
                    return;
                }
            }

            // Otherwise paste to thumbnail
            handleThumbnailFile(file);
            e.preventDefault();
            break;
        }
    }
});



// Add step
let stepCounter = 0;

$('addStepBtn').addEventListener('click', () => {
    stepCounter++;
    const container = $('projectStepsContainer');
    const stepDiv = document.createElement('div');
    stepDiv.className = 'form-section';
    stepDiv.dataset.step = stepCounter;
    stepDiv.innerHTML = `
        <h3>Bước ${stepCounter}</h3>
        <div class="form-group">
            <label>Ảnh minh họa (tùy chọn)</label>
            <div class="upload-zone step-upload" data-step="${stepCounter}">
                <div class="upload-content">
                    <i class="ri-image-add-line"></i>
                    <p>Kéo thả ảnh hoặc click</p>
                    <small>Hoặc Ctrl+V</small>
                </div>
                <img class="preview hidden step-preview-${stepCounter}">
                <button type="button" class="btn-remove hidden step-remove-${stepCounter}">
                    <i class="ri-close-circle-fill"></i>
                </button>
            </div>
            <input type="file" class="hidden step-file-${stepCounter}" accept="image/*">
        </div>
        <div class="form-group">
            <label>Mô tả *</label>
            <textarea class="step-desc-${stepCounter}" rows="3" placeholder="Mô tả chi tiết..."></textarea>
        </div>
        ${stepCounter > 1 ? `<button type="button" class="btn-remove" onclick="removeStep(${stepCounter})" style="position:absolute;top:1.5rem;right:1.5rem;"><i class="ri-close-circle-fill"></i></button>` : ''}
    `;
    container.appendChild(stepDiv);
    setupStepUpload(stepCounter);
});

function setupStepUpload(stepNum) {
    const uploadZone = document.querySelector(`.step-upload[data-step="${stepNum}"]`);
    const fileInput = document.querySelector(`.step-file-${stepNum}`);
    const preview = document.querySelector(`.step-preview-${stepNum}`);
    const removeBtn = document.querySelector(`.step-remove-${stepNum}`);

    uploadZone.addEventListener('click', (e) => {
        if (e.target === removeBtn || removeBtn.contains(e.target)) return;
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleStepFile(file, stepNum);
    });

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.style.borderColor = '#0ea5e9';
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.style.borderColor = '';
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.style.borderColor = '';
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleStepFile(file, stepNum);
        }
    });

    removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        delete stepImages[stepNum];
        preview.classList.add('hidden');
        removeBtn.classList.add('hidden');
        uploadZone.querySelector('.upload-content').style.display = 'block';
        fileInput.value = '';
    });
}

function handleStepFile(file, stepNum) {
    if (!file.type.startsWith('image/')) {
        showToast('Vui lòng chọn file ảnh!', 'error');
        return;
    }

    stepImages[stepNum] = file;

    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = document.querySelector(`.step-preview-${stepNum}`);
        const removeBtn = document.querySelector(`.step-remove-${stepNum}`);
        const uploadZone = document.querySelector(`.step-upload[data-step="${stepNum}"]`);

        preview.src = e.target.result;
        preview.classList.remove('hidden');
        removeBtn.classList.remove('hidden');
        uploadZone.querySelector('.upload-content').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

window.removeStep = (stepNum) => {
    const stepDiv = document.querySelector(`[data-step="${stepNum}"]`).parentElement;
    stepDiv.remove();
    delete stepImages[stepNum];

    // Renumber steps
    const steps = $('projectStepsContainer').querySelectorAll('.form-section');
    steps.forEach((step, index) => {
        step.querySelector('h3').textContent = `Bước ${index + 1}`;
    });
};

// Submit project
$('submitProjectBtn').addEventListener('click', async () => {
    const name = $('projectName').value.trim();
    const description = $('projectDescription').value.trim();
    const difficulty = $('projectDifficulty').value;
    const time = parseInt($('projectTime').value);
    const field = $('projectField').value;
    const materialsOther = $('projectMaterialsOther').value.trim();

    if (!name || !description) {
        showToast('Vui lòng điền đầy đủ thông tin!', 'error');
        return;
    }

    if (!thumbnailFile) {
        showToast('Vui lòng chọn ảnh bìa!', 'error');
        return;
    }

    const steps = [];
    const stepDivs = $('projectStepsContainer').querySelectorAll('.form-section');
    for (let i = 0; i < stepDivs.length; i++) {
        const desc = stepDivs[i].querySelector('textarea').value.trim();
        if (!desc) {
            showToast(`Vui lòng nhập mô tả cho bước ${i + 1}!`, 'error');
            return;
        }
        steps.push({ description: desc });
    }

    if (steps.length === 0) {
        showToast('Vui lòng thêm ít nhất 1 bước!', 'error');
        return;
    }

    const btn = $('submitProjectBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang tải ảnh lên...';

    try {
        // Upload thumbnail
        const thumbnailUrl = await uploadToImgBB(thumbnailFile);

        // Upload step images
        btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang tải ảnh các bước...';
        for (let i = 0; i < steps.length; i++) {
            const stepNum = i + 1;
            if (stepImages[stepNum]) {
                steps[i].image = await uploadToImgBB(stepImages[stepNum]);
            }
        }

        // Prepare materials
        const materials = currentSelectedMaterials.map(m => ({
            key: m.key,
            label: m.label,
            quantity: m.qty
        }));

        if (materialsOther) {
            const otherLines = materialsOther.split('\n').filter(line => line.trim());
            otherLines.forEach(line => {
                materials.push({
                    key: 'other',
                    label: line.trim(),
                    quantity: 1
                });
            });
        }

        // Save to Firestore
        btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang lưu dự án...';
        await addDoc(collection(db, 'projects'), {
            title: name,
            description: description,
            difficulty: difficulty,
            estimated_time: time,
            field: field,
            thumbnail: thumbnailUrl,
            materials: materials,
            steps: steps,
            type: 'system',
            status: 'approved',
            is_verified: true,
            author_id: 'admin',
            author_name: 'AI 4 Green',
            created_at: serverTimestamp(),
            likes: 0,
            views: 0
        });

        showToast('Đã đăng dự án thành công!', 'success');

        // Reset form
        $('projectName').value = '';
        $('projectDescription').value = '';
        $('projectTime').value = 30;
        $('projectMaterialsOther').value = '';
        currentSelectedMaterials = [];
        renderSelectedMaterials();
        thumbnailFile = null;
        stepImages = {};
        $('thumbnailPreview').classList.add('hidden');
        $('removeThumbnailBtn').classList.add('hidden');
        $('thumbnailDropZone').querySelector('.upload-content').style.display = 'block';
        $('projectStepsContainer').innerHTML = '';
        stepCounter = 0;

        loadStats();

    } catch (error) {
        console.error('Error submitting project:', error);
        showToast('Lỗi khi đăng dự án: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="ri-send-plane-fill"></i> Đăng dự án';
    }
});

async function uploadToImgBB(file) {
    const formData = new FormData();
    formData.append('image', file);

    const response = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: 'POST',
        body: formData
    });

    const result = await response.json();
    if (!result.success) {
        throw new Error('Upload ảnh thất bại');
    }

    return result.data.url;
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function formatDate(timestamp) {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('vi-VN');
}

function formatTime(timestamp) {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diff = Math.floor((now - date) / 1000);

    if (diff < 60) return 'Vừa xong';
    if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} ngày trước`;
    return date.toLocaleDateString('vi-VN');
}

function getStatusText(status) {
    const statusMap = {
        'approved': 'Đã duyệt',
        'pending': 'Chờ duyệt',
        'rejected': 'Từ chối'
    };
    return statusMap[status] || 'Chờ duyệt';
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <i class="ri-${type === 'success' ? 'check-line' : type === 'error' ? 'error-warning-line' : 'information-line'}"></i>
        <span>${message}</span>
    `;

    const container = $('toastContainer');
    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 100);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ============================================================
// INITIALIZATION
// ============================================================

initMaterialSelector();
initThumbnailUpload();

// Add first step by default
$('addStepBtn').click();

console.log('🚀 Admin Dashboard loaded successfully');
