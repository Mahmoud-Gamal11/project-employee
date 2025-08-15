let currentUser = null;
let users = JSON.parse(localStorage.getItem('users')) || [
    { id: 1, email: 'admin@test.com', password: 'password123', role: 'super_admin', company: 'TestCorp', department: '' }
];
let logs = JSON.parse(localStorage.getItem('logs')) || [
    { user_id: 1, action: 'check-in', latitude: 30.123, longitude: 31.456, timestamp: '2025-08-14T09:00:00Z', hours_worked: null },
    { user_id: 1, action: 'check-out', latitude: 30.123, longitude: 31.456, timestamp: '2025-08-14T17:00:00Z', hours_worked: 8 }
];
let companySettings = JSON.parse(localStorage.getItem('companySettings')) || {
    geofence: '30.123,31.456',
    timezone: 'GMT+2',
    alertThreshold: 15,
    subscription: 'Basic'
};

// Initialize dark mode
if (localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark');
    document.getElementById('dark-mode-toggle').textContent = '☀️';
}

// GSAP animations
function animateSection(section) {
    gsap.from(section, { opacity: 0, y: 50, duration: 0.8, ease: 'power3.out' });
    gsap.from(section.querySelectorAll('h2, p, button, .card'), {
        opacity: 0,
        y: 20,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power2.out',
        delay: 0.2
    });
}

// On-page notifications
function showNotification(message, type = 'success') {
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.classList.remove('hidden');
    gsap.fromTo(notification, 
        { opacity: 0, y: -20 }, 
        { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', onComplete: () => {
            setTimeout(() => {
                gsap.to(notification, { 
                    opacity: 0, 
                    y: -20, 
                    duration: 0.5, 
                    ease: 'power3.in', 
                    onComplete: () => notification.classList.add('hidden') 
                });
            }, 3000);
        }
    });
}

function showSection(sectionId) {
    document.querySelectorAll('section').forEach(s => {
        s.classList.add('hidden');
        s.classList.remove('animate-in');
    });
    const target = document.getElementById(sectionId);
    if (target) {
        target.classList.remove('hidden');
        animateSection(target);
    } else {
        document.getElementById('error-404').classList.remove('hidden');
        animateSection(document.getElementById('error-404'));
    }
    document.getElementById('nav').classList.toggle('hidden', ['login-section', 'signup-section', 'home'].includes(sectionId));
    if (currentUser) {
        document.getElementById('user-mgmt-btn').classList.toggle('hidden', !['admin', 'super_admin'].includes(currentUser.role));
        document.getElementById('integrations-btn').classList.toggle('hidden', !['admin', 'super_admin'].includes(currentUser.role));
        document.getElementById('subscription-btn').classList.toggle('hidden', currentUser.role !== 'super_admin');
        if (sectionId === 'reports' && ['manager', 'admin', 'super_admin'].includes(currentUser.role)) {
            populateUserFilter();
            loadReports();
        }
    }
}

function showSpinner(id) {
    document.getElementById(id).style.display = 'block';
}
function hideSpinner(id) {
    document.getElementById(id).style.display = 'none';
}

// Login
document.getElementById('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    showSpinner('login-spinner');
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    setTimeout(() => {
        const user = users.find(u => u.email === email && u.password === password);
        if (user) {
            currentUser = user;
            localStorage.setItem('currentUser', JSON.stringify(user));
            document.getElementById('user-name').textContent = user.email;
            document.getElementById('user-role').textContent = user.role;
            document.getElementById('current-plan').textContent = companySettings.subscription;
            loadPersonalLogs();
            calculateStats();
            if (['manager', 'admin', 'super_admin'].includes(user.role)) {
                loadReports();
            }
            if (['admin', 'super_admin'].includes(user.role)) {
                loadUsers();
            }
            showSection('dashboard');
            showNotification('Login successful', 'success');
        } else {
            showNotification('Invalid credentials', 'error');
        }
        hideSpinner('login-spinner');
    }, 1000);
});

// Signup
document.getElementById('signup-form').addEventListener('submit', async e => {
    e.preventDefault();
    showSpinner('signup-spinner');
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const role = document.getElementById('signup-role').value;
    const company = document.getElementById('signup-company').value;
    setTimeout(() => {
        if (users.find(u => u.email === email)) {
            showNotification('Email already exists', 'error');
        } else {
            const newUser = { id: users.length + 1, email, password, role, company, department: '' };
            users.push(newUser);
            localStorage.setItem('users', JSON.stringify(users));
            showNotification('Account created successfully! Please log in.', 'success');
            showSection('login-section');
        }
        hideSpinner('signup-spinner');
    }, 1000);
});

// Logout
function logout() {
    localStorage.removeItem('currentUser');
    currentUser = null;
    showSection('home');
    showNotification('Logged out', 'success');
}

// Check In
function checkIn() {
    showSpinner('checkin-spinner');
    getLocation(pos => {
        const log = {
            user_id: currentUser.id,
            action: 'check-in',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timestamp: new Date().toISOString(),
            hours_worked: null
        };
        logs.push(log);
        localStorage.setItem('logs', JSON.stringify(logs));
        document.getElementById('status').textContent = `Checked in at ${new Date().toLocaleString()}`;
        loadPersonalLogs();
        calculateStats();
        showNotification(`Checked in at (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`, 'success');
        hideSpinner('checkin-spinner');
    });
}

// Check Out
function checkOut() {
    showSpinner('checkout-spinner');
    getLocation(pos => {
        const lastCheckIn = logs.filter(l => l.user_id === currentUser.id && l.action === 'check-in')
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
        let hoursWorked = null;
        if (lastCheckIn) {
            hoursWorked = (new Date() - new Date(lastCheckIn.timestamp)) / (1000 * 60 * 60);
        }
        const log = {
            user_id: currentUser.id,
            action: 'check-out',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timestamp: new Date().toISOString(),
            hours_worked: hoursWorked
        };
        logs.push(log);
        localStorage.setItem('logs', JSON.stringify(logs));
        document.getElementById('status').textContent = `Checked out at ${new Date().toLocaleString()}`;
        loadPersonalLogs();
        calculateStats();
        showNotification(`Checked out at (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`, 'success');
        hideSpinner('checkout-spinner');
    });
}

function getLocation(callback) {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            callback,
            () => {
                callback({ coords: { latitude: 30.123, longitude: 31.456 } });
            }
        );
    } else {
        callback({ coords: { latitude: 30.123, longitude: 31.456 } });
    }
}

// Load personal logs
function loadPersonalLogs() {
    const tbody = document.getElementById('personal-logs');
    tbody.innerHTML = '';
    logs.filter(l => l.user_id === currentUser.id).forEach(log => {
        const tr = document.createElement('tr');
        tr.className = 'dark:bg-gray-800';
        tr.innerHTML = `<td class="border p-3">${log.action}</td><td class="border p-3">${new Date(log.timestamp).toLocaleString()}</td><td class="border p-3">${log.latitude}, ${log.longitude}</td><td class="border p-3">${log.hours_worked?.toFixed(2) || ''}</td>`;
        tbody.appendChild(tr);
    });
}

// Calculate stats
function calculateStats() {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);
    const userLogs = logs.filter(l => l.user_id === currentUser.id && new Date(l.timestamp) >= weekStart);
    const hoursThisWeek = userLogs.reduce((sum, log) => sum + (log.hours_worked || 0), 0);
    const lastCheckIn = userLogs.find(l => l.action === 'check-in')?.timestamp;
    document.getElementById('hours-this-week').textContent = hoursThisWeek.toFixed(2);
    document.getElementById('last-checkin').textContent = lastCheckIn ? new Date(lastCheckIn).toLocaleString() : 'Not Available';
}

// Populate user filter for reports
function populateUserFilter() {
    const userSelect = document.getElementById('report-user');
    userSelect.innerHTML = '<option value="">All Users</option>';
    users.filter(u => u.company === currentUser.company).forEach(user => {
        const option = document.createElement('option');
        option.value = user.id;
        option.textContent = user.email;
        userSelect.appendChild(option);
    });
}

// Load reports
function loadReports(filteredLogs = null) {
    if (!['manager', 'admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    const displayLogs = filteredLogs || logs.filter(l => users.find(u => u.id === l.user_id).company === currentUser.company);
    const tbody = document.getElementById('reports-table');
    tbody.innerHTML = '';
    displayLogs.forEach(log => {
        const user = users.find(u => u.id === log.user_id);
        const tr = document.createElement('tr');
        tr.className = 'dark:bg-gray-800';
        tr.innerHTML = `<td class="border p-3">${user.email}</td><td class="border p-3">${log.action}</td><td class="border p-3">${new Date(log.timestamp).toLocaleString()}</td><td class="border p-3">${log.latitude}, ${log.longitude}</td><td class="border p-3">${log.hours_worked?.toFixed(2) || ''}</td>`;
        tbody.appendChild(tr);
    });
    updateReportSummary(displayLogs);
    drawChart(displayLogs);
}

// Update report summary
function updateReportSummary(logs) {
    const totalHours = logs.reduce((sum, log) => sum + (log.hours_worked || 0), 0);
    const userIds = [...new Set(logs.map(l => l.user_id))];
    const activeUsers = userIds.length;
    const checkIns = logs.filter(l => l.action === 'check-in').length;
    const totalActions = logs.length;
    const attendanceRate = totalActions > 0 ? ((checkIns / totalActions) * 100).toFixed(1) : 0;
    document.getElementById('total-hours').textContent = totalHours.toFixed(2);
    document.getElementById('attendance-rate').textContent = `${attendanceRate}%`;
    document.getElementById('active-users').textContent = activeUsers;
}

// Filter and sort reports
function filterReports() {
    const start = document.getElementById('report-start').value;
    const end = document.getElementById('report-end').value;
    const dept = document.getElementById('report-dept').value;
    const userId = document.getElementById('report-user').value;
    const sort = document.getElementById('sort-reports').value;
    let filteredLogs = logs.filter(l => users.find(u => u.id === l.user_id).company === currentUser.company);
    if (start) filteredLogs = filteredLogs.filter(l => new Date(l.timestamp) >= new Date(start));
    if (end) filteredLogs = filteredLogs.filter(l => new Date(l.timestamp) <= new Date(end));
    if (dept) filteredLogs = filteredLogs.filter(l => users.find(u => u.id === l.user_id).department === dept);
    if (userId) filteredLogs = filteredLogs.filter(l => l.user_id === parseInt(userId));
    if (sort === 'date-asc') {
        filteredLogs.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    } else if (sort === 'date-desc') {
        filteredLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } else if (sort === 'user') {
        filteredLogs.sort((a, b) => users.find(u => u.id === a.user_id).email.localeCompare(users.find(u => u.id === b.user_id).email));
    } else if (sort === 'action') {
        filteredLogs.sort((a, b) => a.action.localeCompare(b.action));
    }
    loadReports(filteredLogs);
}

// Download filtered reports
function downloadFilteredReports() {
    const start = document.getElementById('report-start').value;
    const end = document.getElementById('report-end').value;
    const dept = document.getElementById('report-dept').value;
    const userId = document.getElementById('report-user').value;
    let filteredLogs = logs.filter(l => users.find(u => u.id === l.user_id).company === currentUser.company);
    if (start) filteredLogs = filteredLogs.filter(l => new Date(l.timestamp) >= new Date(start));
    if (end) filteredLogs = filteredLogs.filter(l => new Date(l.timestamp) <= new Date(end));
    if (dept) filteredLogs = filteredLogs.filter(l => users.find(u => u.id === l.user_id).department === dept);
    if (userId) filteredLogs = filteredLogs.filter(l => l.user_id === parseInt(userId));
    let csv = 'User,Action,Time,Latitude,Longitude,Hours Worked\n';
    filteredLogs.forEach(log => {
        const user = users.find(u => u.id === log.user_id);
        csv += `${user.email},${log.action},${new Date(log.timestamp).toLocaleString()},${log.latitude},${log.longitude},${log.hours_worked?.toFixed(2) || ''}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'filtered-attendance-reports.csv';
    a.click();
    showNotification('Filtered report exported successfully', 'success');
}

// Chart
let chart;
function drawChart(logs) {
    const ctx = document.getElementById('attendance-chart').getContext('2d');
    if (chart) chart.destroy();
    const dates = [...new Set(logs.map(l => new Date(l.timestamp).toLocaleDateString()))];
    const hoursByDate = dates.map(d => {
        return logs.filter(l => new Date(l.timestamp).toLocaleDateString() === d)
            .reduce((sum, l) => sum + (l.hours_worked || 0), 0);
    });
    chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: dates,
            datasets: [{
                label: 'Work Hours',
                data: hoursByDate,
                backgroundColor: 'rgba(59, 130, 246, 0.5)',
                borderColor: 'rgba(59, 130, 246, 1)',
                borderWidth: 1
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Hours Worked',
                        font: { family: 'Inter', size: 14 }
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Date',
                        thefont: { family: 'Inter', size: 14 }
                    }
                }
            },
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        font: { family: 'Inter', size: 12 }
                    }
                },
                tooltip: {
                    backgroundColor: '#1f2937',
                    titleFont: { family: 'Inter' },
                    bodyFont: { family: 'Inter' }
                }
            },
            animation: {
                duration: 1000,
                easing: 'easeOutQuart'
            }
        }
    });
}

// Export CSV
function exportCSV() {
    if (!['manager', 'admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    let csv = 'User,Action,Time,Latitude,Longitude,Hours Worked\n';
    logs.filter(l => users.find(u => u.id === l.user_id).company === currentUser.company).forEach(log => {
        const user = users.find(u => u.id === log.user_id);
        csv += `${user.email},${log.action},${new Date(log.timestamp).toLocaleString()},${log.latitude},${log.longitude},${log.hours_worked?.toFixed(2) || ''}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance-reports.csv';
    a.click();
    showNotification('CSV exported successfully', 'success');
}

// Export PDF (mock)
function exportPDF() {
    showNotification('PDF export requires jsPDF in production', 'error');
}

// User Management
document.getElementById('add-user-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!['admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    const email = document.getElementById('add-email').value;
    const password = document.getElementById('add-password').value;
    const role = document.getElementById('add-role').value;
    const dept = document.getElementById('add-dept').value;
    if (users.find(u => u.email === email)) {
        showNotification('Email already exists', 'error');
        return;
    }
    users.push({ id: users.length + 1, email, password, role, company: currentUser.company, department: dept });
    localStorage.setItem('users', JSON.stringify(users));
    loadUsers();
    showNotification('User added successfully', 'success');
});

function loadUsers() {
    if (!['admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    const tbody = document.getElementById('users-table');
    tbody.innerHTML = '';
    users.filter(u => u.company === currentUser.company).forEach(user => {
        const tr = document.createElement('tr');
        tr.className = 'dark:bg-gray-800';
        tr.innerHTML = `<td class="border p-3">${user.email}</td><td class="border p-3">${user.role}</td><td class="border p-3">${user.department || ''}</td><td class="border p-3"><button class="bg-yellow-600 text-white px-2 py-1 rounded-lg font-medium" onclick="editUser('${user.email}')">Edit</button> <button class="bg-red-600 text-white px-2 py-1 rounded-lg font-medium" onclick="deleteUser('${user.email}')">Delete</button></td>`;
        tbody.appendChild(tr);
    });
}

function editUser(email) {
    showNotification(`Edit user ${email} - Implement in production`, 'error');
}

function deleteUser(email) {
    if (!['admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    users = users.filter(u => u.email !== email);
    localStorage.setItem('users', JSON.stringify(users));
    loadUsers();
    showNotification('User deleted successfully', 'success');
}

function bulkImport() {
    showNotification('Bulk CSV import - Implement file upload in production', 'error');
}

// Settings
document.getElementById('update-profile').addEventListener('submit', async e => {
    e.preventDefault();
    const password = document.getElementById('new-password').value;
    if (password) {
        const user = users.find(u => u.id === currentUser.id);
        user.password = password;
        localStorage.setItem('users', JSON.stringify(users));
        showNotification('Password updated successfully', 'success');
    }
});

function saveCompanySettings() {
    companySettings.geofence = document.getElementById('geofence').value;
    companySettings.timezone = document.getElementById('timezone').value;
    companySettings.alertThreshold = document.getElementById('alert-threshold').value;
    localStorage.setItem('companySettings', JSON.stringify(companySettings));
    showNotification('Settings saved successfully', 'success');
}

// Integrations (mock)
function connectHR() {
    if (!['admin', 'super_admin'].includes(currentUser.role)) {
        showNotification('Unauthorized', 'error');
        return;
    }
    document.getElementById('integration-status').textContent = 'Connected';
    showNotification('HR integration successful (mock)', 'success');
}

function testConnection() {
    showNotification('Test connection successful (mock)', 'success');
}

// Subscription
function upgradeSubscription() {
    if (currentUser.role !== 'super_admin') {
        showNotification('Unauthorized', 'error');
        return;
    }
    companySettings.subscription = 'Premium';
    localStorage.setItem('companySettings', JSON.stringify(companySettings));
    document.getElementById('current-plan').textContent = 'Premium';
    showNotification('Upgraded to Premium successfully', 'success');
}

function processPayment() {
    showNotification('Payment processing via Stripe - Implement in production', 'error');
}

// Dark mode
function toggleDarkMode() {
    document.body.classList.toggle('dark');
    const isDark = document.body.classList.contains('dark');
    document.getElementById('dark-mode-toggle').textContent = isDark ? '☀️' : '🌙';
    localStorage.setItem('darkMode', isDark);
    showNotification(`Dark mode ${isDark ? 'enabled' : 'disabled'}`, 'success');
}

// PWA offline support
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(() => {
        console.log('Service Worker registered');
    }).catch(err => console.error('Service Worker error:', err));
}

// Initial load
function init() {
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        document.getElementById('user-name').textContent = currentUser.email;
        document.getElementById('user-role').textContent = currentUser.role;
        document.getElementById('current-plan').textContent = companySettings.subscription;
        loadPersonalLogs();
        calculateStats();
        if (['manager', 'admin', 'super_admin'].includes(currentUser.role)) {
            loadReports();
        }
        if (['admin', 'super_admin'].includes(currentUser.role)) {
            loadUsers();
        }
        showSection('dashboard');
    } else {
        showSection('home');
    }
}

init();